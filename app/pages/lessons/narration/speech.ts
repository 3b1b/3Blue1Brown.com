import type { PhrasingContent } from "mdast";
import type {} from "mdast-util-math";
import { range } from "lodash-es";

// turns sentence into plain english for text-to-speech, reading tex the way a math teacher would aloud

// spoken text of sentence
export const speak = (nodes: PhrasingContent[]) =>
  finish(nodes.map(speakNode).join(""));

// spoken text that still has symbols, i.e. a rule is missing
export const hasSymbols = (speech: string) =>
  /[^\p{L}\p{N}\s,.;:?!'"’‘“”()\-—–…%]/u.test(speech);

const speakNode = (node: PhrasingContent): string => {
  if (node.type === "text") return prose(node.value);
  if (node.type === "inlineMath") return ` ${speakTex(node.value)} `;
  if (node.type === "inlineCode") return node.value;
  if (node.type === "break") return ", ";
  if ("children" in node) return node.children.map(speakNode).join("");
  // footnote references, images, etc.
  return "";
};

// rules for text outside of math
const proseRules: [RegExp, string][] = [
  [/\be\.g\.,?/g, "for example,"],
  [/\bi\.e\.,?/g, "that is,"],
  [/\betc\./g, "etcetera."],
  [/\bvs\.?(?=\s)/g, "versus"],
  // 2d -> 2D, so it isn't read as "second"
  [/\b(\d)d\b/g, "$1D"],
  // 2x2 matrix
  [/\b(\d)x(\d)\b/g, "$1 by $2"],
  // editorial brackets in quotes
  [/[[\]]/g, ""],
  [/×/g, " times "],
  [/−/g, " minus "],
  [/→/g, " goes to "],
  [/≠/g, " does not equal "],
  [/≈/g, " is approximately "],
  [/λ/g, " lambda "],
  [/π/g, " pi "],
  [/θ/g, " theta "],
  [/°/g, " degrees "],
  [/&/g, " and "],
];

const prose = (text: string) =>
  proseRules
    .reduce((text, [regex, words]) => text.replace(regex, words), text)
    .replace(/\b(\d+)\/(\d+)\b/g, (match, numerator: string, denominator) =>
      renderFraction(
        [{ type: "num", value: numerator }],
        [{ type: "num", value: denominator }],
      ),
    );

// letter "a" on its own is read as article "uh", and "ay" as "eye"
const letterA = "eigh";

// final cleanup of whole sentence
const finish = (text: string) =>
  text
    .replace(/\s+/g, " ")
    // attribution dash, e.g. "- Hermann Weyl"
    .replace(/^\s*[-–—]\s*/, "")
    // capital A mid-sentence is a name, e.g. "the matrix A on the left"
    .replace(/(?<=[^\s.!?:"“]\s+)A\b(?![-'’])/g, letterA)
    // math right after word it repeats, e.g. "the vector $[1, 2]$"
    .replace(/\b(the|an?) the\b/g, "the")
    .replace(/\bmatrix the quantity\b/g, "matrix")
    .replace(
      /\b(vectors?|coordinates|column|matrix|matrices|entries) the (vector|matrix)\b/g,
      "$1",
    )
    // math before hyphen, e.g. "$x$-axis"
    .replace(/\s+-(?=[a-z])/g, "-")
    .replace(/\s+([,.;:?!])/g, "$1")
    .replace(/,(\s*,)+/g, ",")
    .replace(/,\s*([.;:?!])/g, "$1")
    .replace(/,(?=\p{L})/gu, ", ")
    .replace(/^[,\s]+|[,\s]+$/g, "")
    .trim();

// -----------------------------------------------------------------------------
// tex

type Token = { type: "cmd" | "num" | "ch" | "text"; value: string };

type MathNode = (
  | {
      type: "num" | "var" | "op" | "rel" | "word" | "fn" | "text";
      value: string;
    }
  | { type: "comma" }
  // braces (or styling like \mathbf), or brackets when paren is true
  | { type: "group"; items: MathNode[]; paren: boolean }
  | { type: "hat"; items: MathNode[] }
  | { type: "frac"; numerator: MathNode[]; denominator: MathNode[] }
  | { type: "sqrt"; items: MathNode[] }
  | { type: "matrix"; rows: MathNode[][][] }
) & {
  // written as vector, e.g. \vec{v} or \mathbf{v}
  vector?: boolean;
  sup?: MathNode[];
  sub?: MathNode[];
};

const greek = [
  "alpha",
  "beta",
  "gamma",
  "delta",
  "epsilon",
  "theta",
  "lambda",
  "mu",
  "pi",
  "rho",
  "sigma",
  "tau",
  "phi",
  "omega",
];

const relations: Record<string, string> = {
  "=": "equals",
  "<": "is less than",
  ">": "is greater than",
  neq: "does not equal",
  ne: "does not equal",
  le: "is less than or equal to",
  leq: "is less than or equal to",
  ge: "is greater than or equal to",
  geq: "is greater than or equal to",
  approx: "is approximately",
  to: "goes to",
  rightarrow: "goes to",
  mapsto: "maps to",
  Rightarrow: "implies",
  implies: "implies",
  in: "in",
};

const operators: Record<string, string> = {
  "+": "+",
  "-": "-",
  "−": "-",
  "/": "/",
  "*": "times",
  "±": "pm",
  "×": "times",
  "·": "cdot",
  pm: "pm",
  cdot: "cdot",
  times: "times",
  div: "divided by",
};

const functions: Record<string, string> = {
  det: "the determinant of",
  rank: "the rank of",
  dim: "the dimension of",
  sin: "sine of",
  cos: "cosine of",
  tan: "tangent of",
  log: "log of",
  ln: "natural log of",
  exp: "e to the",
};

// letters followed by brackets that mean "of" (a function), not "times"
const functionLetters = ["f", "g", "h", "L", "T", "p", "q", "b"];

// formatting with no effect on how math is read
const ignored = [
  "displaystyle",
  "textstyle",
  "big",
  "Big",
  "bigg",
  "Bigg",
  "limits",
  ",",
  ";",
  ":",
  "!",
  " ",
  "{",
  "}",
  "$",
];

const ordinalWords = ["first", "second", "third", "fourth", "fifth"];

const fractionWords = [
  "",
  "",
  "half",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
  "tenth",
];

const speakTex = (tex: string) => render(parseList(tokenize(tex), () => false));

const tokenize = (tex: string) => {
  const tokens: Token[] = [];
  let index = 0;
  while (index < tex.length) {
    const rest = tex.slice(index);
    // raw text, with balanced braces
    const text = rest.match(/^\\(text|textrm|mbox)\s*\{/)?.[0];
    const command = rest.match(/^\\([a-zA-Z]+|.)/);
    const number = rest.match(/^\d+(\.\d+)?/)?.[0];
    if (text) {
      let end = text.length;
      for (let depth = 1; end < rest.length && depth; end++)
        depth += rest[end] === "{" ? 1 : rest[end] === "}" ? -1 : 0;
      tokens.push({ type: "text", value: rest.slice(text.length, end - 1) });
      index += end;
    } else if (command) {
      tokens.push({ type: "cmd", value: command[1] ?? "" });
      index += command[0].length;
    } else if (number) {
      tokens.push({ type: "num", value: number });
      index += number.length;
    } else {
      if (!/\s/.test(rest.charAt(0)))
        tokens.push({ type: "ch", value: rest.charAt(0) });
      index++;
    }
  }
  return tokens;
};

const is =
  (type: Token["type"], ...values: string[]) =>
  (token?: Token) =>
    token?.type === type && values.includes(token.value);

// parse tokens until stop token (not consumed) or end
const parseList = (
  tokens: Token[],
  stop: (token: Token) => boolean,
): MathNode[] => {
  const list: MathNode[] = [];
  for (let token = tokens[0]; token && !stop(token); token = tokens[0]) {
    tokens.shift();
    // super/subscript, applied to previous item
    if (is("ch", "^", "_")(token)) {
      const last = list.at(-1) ?? { type: "group", items: [], paren: false };
      if (!list.length) list.push(last);
      last[token.value === "^" ? "sup" : "sub"] = parseArg(tokens);
      continue;
    }
    const node = parseAtom(token, tokens);
    if (node) list.push(node);
  }

  // 5/3 -> fraction
  for (let index = 1; index < list.length - 1; index++) {
    const [numerator, slash, denominator] = list.slice(index - 1, index + 2);
    if (
      slash?.type === "op" &&
      slash.value === "/" &&
      numerator?.type === "num" &&
      denominator?.type === "num"
    )
      list.splice(index - 1, 3, {
        type: "frac",
        numerator: [numerator],
        denominator: [denominator],
      });
  }

  return list;
};

// parse single argument of command, e.g. \hat{x} or \hat x or \frac12
const parseArg = (tokens: Token[]): MathNode[] => {
  const token = tokens.shift();
  if (!token) return [];
  if (is("ch", "{")(token)) return parseGroup(tokens, is("ch", "}"));
  if (token.type === "num" && /^\d\d+$/.test(token.value)) {
    tokens.unshift({ type: "num", value: token.value.slice(1) });
    return [{ type: "num", value: token.value.charAt(0) }];
  }
  const node = parseAtom(token, tokens);
  return node ? [node] : [];
};

// parse until closing token, and consume it
const parseGroup = (tokens: Token[], close: (token: Token) => boolean) => {
  const items = parseList(tokens, close);
  tokens.shift();
  return items;
};

// read name in braces, e.g. environment name
const readName = (tokens: Token[]) => {
  if (is("ch", "{")(tokens[0])) tokens.shift();
  const end = tokens.findIndex(is("ch", "}"));
  const name = tokens.splice(0, end + 1).slice(0, -1);
  return name.map((token) => token.value).join("");
};

const parseAtom = (token: Token, tokens: Token[]): MathNode | undefined => {
  const { type, value } = token;

  if (type === "num") return { type: "num", value };
  if (type === "text") return { type: "text", value };

  if (type === "ch") {
    if (value === "{")
      return {
        type: "group",
        items: parseGroup(tokens, is("ch", "}")),
        paren: false,
      };
    if (value === "(" || value === "[")
      return {
        type: "group",
        items: parseGroup(
          tokens,
          (token) =>
            is("ch", value === "(" ? ")" : "]")(token) ||
            is("cmd", "right")(token),
        ),
        paren: true,
      };
    if (value === "," || value === ";") return { type: "comma" };
    if (value === "'") return { type: "word", value: "prime" };
    if (value in relations)
      return { type: "rel", value: relations[value] ?? "" };
    if (value in operators)
      return { type: "op", value: operators[value] ?? "" };
    if (/[a-zA-Z]/.test(value)) return { type: "var", value };
    return;
  }

  // commands
  if (value === "left") {
    const open = tokens.shift();
    const items = parseGroup(tokens, is("cmd", "right"));
    // closing delimiter
    tokens.shift();
    if (items.length === 1 && items[0]?.type === "matrix") return items[0];
    return { type: "group", items, paren: is("ch", "(", "[")(open) };
  }
  if (value === "begin") {
    // column spec, e.g. {cc}
    if (readName(tokens) === "array") readName(tokens);
    return parseMatrix(tokens);
  }
  if (["frac", "dfrac", "tfrac"].includes(value))
    return {
      type: "frac",
      numerator: parseArg(tokens),
      denominator: parseArg(tokens),
    };
  if (value === "sqrt") return { type: "sqrt", items: parseArg(tokens) };
  if (
    ["vec", "overrightarrow", "mathbf", "boldsymbol", "bm", "textbf"].includes(
      value,
    )
  )
    return {
      type: "group",
      items: parseArg(tokens),
      paren: false,
      vector: true,
    };
  if (["mathrm", "mathit", "mathbb", "mathcal", "operatorname"].includes(value))
    return { type: "group", items: parseArg(tokens), paren: false };
  if (value === "hat")
    return { type: "hat", items: parseArg(tokens), vector: true };
  if (value === "imath") return { type: "var", value: "i" };
  if (value === "jmath") return { type: "var", value: "j" };
  if (value === "varphi") return { type: "var", value: "phi" };
  if (greek.includes(value)) return { type: "var", value };
  if (value in relations) return { type: "rel", value: relations[value] ?? "" };
  if (value in operators) return { type: "op", value: operators[value] ?? "" };
  if (value in functions) return { type: "fn", value: functions[value] ?? "" };
  if (["dots", "ldots", "cdots", "vdots", "ddots"].includes(value))
    return { type: "word", value: "and so on" };
  if (value === "infty") return { type: "word", value: "infinity" };
  if (value === "circ") return { type: "word", value: "circ" };
  if (value === "prime") return { type: "word", value: "prime" };
  if (value === "%") return { type: "word", value: "percent" };
  if (["quad", "qquad", "\\"].includes(value)) return { type: "comma" };
  if (value === "color") {
    parseArg(tokens);
    return;
  }
  if (value === "textcolor") {
    parseArg(tokens);
    return { type: "group", items: parseArg(tokens), paren: false };
  }
  if (ignored.includes(value)) return;

  // unknown command, left as is so it gets flagged
  return { type: "word", value: `\\${value}` };
};

// parse rows and cells of matrix environment, until \end
const parseMatrix = (tokens: Token[]): MathNode => {
  const rows: MathNode[][][] = [[]];
  while (tokens.length) {
    const cell = parseList(
      tokens,
      (token) => is("ch", "&")(token) || is("cmd", "\\", "end")(token),
    );
    rows.at(-1)?.push(cell);
    const token = tokens.shift();
    if (is("cmd", "\\")(token)) rows.push([]);
    else if (!is("ch", "&")(token)) {
      readName(tokens);
      break;
    }
  }
  return {
    type: "matrix",
    rows: rows.filter((row) => row.some((cell) => cell.length)),
  };
};

// -----------------------------------------------------------------------------
// tex rendering

// things that can be multiplied by just writing them next to each other
const isOperand = (node?: MathNode) =>
  !!node &&
  ["num", "var", "group", "hat", "frac", "sqrt", "matrix"].includes(node.type);

const isVector = (node?: MathNode): boolean =>
  !!node &&
  (!!node.vector || (node.type === "group" && node.items.some(isVector)));

// single item, possibly negative, e.g. 3 or -3 or v
const isSimple = (items: MathNode[]) =>
  items.length === 1 ||
  (items.length === 2 && items[0]?.type === "op" && items[0].value === "-");

// variable that is a function when followed by brackets
const isFunction = (node?: MathNode): boolean =>
  (node?.type === "var" && functionLetters.includes(node.value) && !node.sup) ||
  (node?.type === "group" && !node.paren && isFunction(node.items.at(-1))) ||
  (node?.type === "group" &&
    node.paren &&
    node.items.some((item) => isFunction(item)));

// word between two things written next to each other, e.g. "f(x)" or "2[1, 2]"
const juxtapose = (previous: MathNode, node: MathNode) => {
  if (node.type === "group" && node.paren)
    return isFunction(previous) ? "of" : "times";
  if (previous.type === "matrix" || node.type === "matrix") return "times";
  if (previous.type === "group" && previous.paren)
    return isSimple(previous.items) ? "" : "times";
  if (previous.type === "frac" && node.type === "group") return "times";
  return "";
};

// whether brackets hold a sum, e.g. (1 + x), so need to be read as "the quantity"
const isSum = (items: MathNode[]) =>
  items.some(
    (item, index) =>
      item.type === "op" &&
      ["+", "-", "pm"].includes(item.value) &&
      isOperand(items[index - 1]),
  );

const render = (nodes: MathNode[]): string =>
  nodes
    .flatMap((node, index) => {
      const previous = nodes[index - 1];
      const next = nodes[index + 1];
      let joiner = "";
      if (
        previous &&
        previous.type !== "fn" &&
        isOperand(previous) &&
        isOperand(node)
      )
        joiner = juxtapose(previous, node);
      return [joiner, renderNode(node, nodes, previous, next)];
    })
    .filter(Boolean)
    .join(" ");

const renderNode = (
  node: MathNode,
  siblings: MathNode[],
  previous?: MathNode,
  next?: MathNode,
): string => {
  let words = renderBase(node, siblings, previous, next);
  if (node.sub?.length) words += ` ${render(node.sub)}`;
  // e.g. "the quantity 1 minus lambda, squared"
  if (
    node.sup?.length &&
    words.startsWith("the quantity") &&
    !words.endsWith(",")
  )
    words += ",";
  if (node.sup?.length) words += ` ${renderSup(node.sup, node)}`;
  return words;
};

const renderBase = (
  node: MathNode,
  siblings: MathNode[],
  previous?: MathNode,
  next?: MathNode,
): string => {
  switch (node.type) {
    case "num":
      return node.value;
    case "var":
      return node.value === "a" || node.value === "A" ? letterA : node.value;
    case "op":
      return renderOperator(node.value, siblings, previous, next);
    case "rel":
    case "word":
    case "fn":
      return node.value === "circ" ? "composed with" : node.value;
    case "text":
      return prose(node.value).replace(/[()]/g, ",");
    case "comma":
      return ",";
    case "hat":
      return `${render(node.items)} hat`;
    case "sqrt":
      return `the square root of ${render(node.items)}${isSimple(node.items) || !next ? "" : ","}`;
    case "frac":
      return renderFraction(node.numerator, node.denominator);
    case "matrix":
      return renderMatrix(node.rows);
    case "group": {
      const words = render(node.items);
      if (!node.paren || !isSum(node.items)) return words;
      // function argument, e.g. L(v + w)
      if (previous && (isFunction(previous) || previous.type === "fn"))
        return `${words}${next ? "," : ""}`;
      return `the quantity ${words}${next ? "," : ""}`;
    }
  }
};

const renderOperator = (
  value: string,
  siblings: MathNode[],
  previous?: MathNode,
  next?: MathNode,
) => {
  if (value === "-")
    return !previous || ["op", "rel", "comma"].includes(previous.type)
      ? "negative"
      : "minus";
  if (value === "+") return "plus";
  if (value === "pm") return "plus or minus";
  if (value === "/") return "over";
  if (value === "cdot")
    return isVector(previous) && isVector(next) ? "dot" : "times";
  if (value === "times") {
    if (isVector(previous) && isVector(next)) return "cross";
    // dimensions, e.g. 2 by 3, unless in equation like 2 times 3 equals 6
    if (
      previous?.type === "num" &&
      next?.type === "num" &&
      !siblings.some((sibling) => sibling.type === "rel")
    )
      return "by";
    return "times";
  }
  return value;
};

const renderSup = (sup: MathNode[], base: MathNode) => {
  const [first, second] = sup;
  const capital = base.type === "var" && /^[A-Z]$/.test(base.value);
  if (sup.length === 1 && first?.type === "num") {
    if (first.value === "2") return "squared";
    if (first.value === "3") return "cubed";
    return `to the ${first.value}th`;
  }
  if (sup.length === 1 && first?.type === "word" && first.value === "circ")
    return "degrees";
  if (sup.length === 1 && first?.type === "var") {
    if (capital && first.value === "T") return "transpose";
    return `to the ${render(sup)}`;
  }
  if (
    capital &&
    first?.type === "op" &&
    first.value === "-" &&
    second?.type === "num" &&
    second.value === "1"
  )
    return "inverse";
  return `to the power ${render(sup)},`;
};

const renderFraction = (numerator: MathNode[], denominator: MathNode[]) => {
  const [top] = numerator;
  const [bottom] = denominator;
  // small proper fractions, e.g. "one third", "2 fifths"
  if (
    top?.type === "num" &&
    bottom?.type === "num" &&
    numerator.length === 1 &&
    denominator.length === 1
  ) {
    const [n, d] = [Number(top.value), Number(bottom.value)];
    const word = fractionWords[d];
    if (Number.isInteger(n) && word && n < d)
      return n === 1
        ? `one ${word}`
        : `${n} ${word === "half" ? "halve" : word}s`;
  }
  const quantity = (items: MathNode[]) =>
    isSum(items) ? `the quantity ${render(items)},` : render(items);
  return `${quantity(numerator)} over ${quantity(denominator)}`;
};

const renderMatrix = (rows: MathNode[][][]) => {
  const width = Math.max(...rows.map((row) => row.length));
  const list = (cells: MathNode[][]) => cells.map(render).join(", ");
  // column vector
  if (width === 1)
    return `the vector ${list(rows.map((row) => row[0] ?? []))},`;
  // row vector
  if (rows.length === 1)
    return `the 1 by ${width} matrix ${list(rows[0] ?? [])},`;
  // read by columns, since that's where basis vectors land
  const columns = range(width).map(
    (column, index) =>
      `${index === width - 1 ? "and " : ""}${ordinalWords[index] ?? ""} column ${list(rows.map((row) => row[column] ?? []))}`,
  );
  return `the matrix with ${columns.join(", ")},`;
};

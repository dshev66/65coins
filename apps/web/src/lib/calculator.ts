const OP_CHARS = "+-×÷*/−";

export function endsWithOperator(input: string): boolean {
  const last = input.slice(-1);
  return OP_CHARS.includes(last);
}

/** Evaluate a simple left-to-right expression with + − × ÷ (no precedence). */
export function evaluateExpression(input: string): number | null {
  const normalized = input
    .replace(/,/g, ".")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/\s/g, "");

  if (!normalized || /[^\d.*/+\-]/.test(normalized)) return null;

  // Incomplete: trailing operator — not a final value yet
  if (/[+\-*/]$/.test(normalized)) return null;

  const tokens = normalized.match(/(\d+\.?\d*|[+\-*/])/g);
  if (!tokens || tokens.length === 0) return null;

  let acc = Number(tokens[0]);
  if (!Number.isFinite(acc)) return null;

  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i];
    const rhs = Number(tokens[i + 1]);
    if (!op || !Number.isFinite(rhs)) return null;
    if (op === "+") acc += rhs;
    else if (op === "-") acc -= rhs;
    else if (op === "*") acc *= rhs;
    else if (op === "/") {
      if (rhs === 0) return null;
      acc /= rhs;
    } else return null;
  }

  return Math.round(acc * 1e6) / 1e6;
}

/** Amount line while typing: "100+" when op pending, else evaluated number. */
export function formatCalcDisplay(expr: string, locale: string): string {
  if (!expr) {
    return (0).toLocaleString(locale, { maximumFractionDigits: 2 });
  }
  if (endsWithOperator(expr)) {
    const op = expr.slice(-1);
    const head = expr.slice(0, -1);
    const n = evaluateExpression(head);
    if (n === null) return expr;
    return `${n.toLocaleString(locale, { maximumFractionDigits: 2 })}${op}`;
  }
  const n = evaluateExpression(expr) ?? 0;
  return n.toLocaleString(locale, { maximumFractionDigits: 2 });
}

export function appendCalcToken(current: string, token: string): string {
  if (token === "back") {
    return current.slice(0, -1);
  }
  if (token === "," || token === ".") {
    const parts = current.split(/[+\-×÷*/]/);
    const last = parts[parts.length - 1] ?? "";
    if (last.includes(",") || last.includes(".")) return current;
    return current.length === 0 ? "0," : `${current},`;
  }
  if ("+-×÷".includes(token)) {
    if (!current) return current;
    if ("+-×÷".includes(current.slice(-1))) {
      return `${current.slice(0, -1)}${token}`;
    }
    return `${current}${token}`;
  }
  return `${current}${token}`;
}

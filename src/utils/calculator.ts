import { maxAmountPaisa } from '../models/ledger';
import { latinDigits } from './phone';

/**
 * Safe recursive-descent arithmetic parser for +, -, *, / and parentheses.
 * Never uses eval() or Function(). Returns null for invalid/unsafe expressions.
 */
export function evaluateAmountExpression(raw: string): number | null {
  const normalized = latinDigits(raw).replace(/,/g, '').replace(/\s+/g, '');
  if (!normalized) return null;
  // Must contain only digits, decimal points, operators, or parentheses
  if (!/^[0-9.+\-*/()]+$/.test(normalized)) return null;
  // Only treat as expression if it has an operator or parens
  if (!/[+\-*/()]/.test(normalized)) return null;

  let pos = 0;

  function peek(): string {
    return normalized[pos] ?? '';
  }

  function consume(): string {
    return normalized[pos++] ?? '';
  }

  function parseExpression(): number | null {
    let left = parseTerm();
    if (left === null) return null;
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
      if (!Number.isFinite(left)) return null;
    }
    return left;
  }

  function parseTerm(): number | null {
    let left = parseFactor();
    if (left === null) return null;
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parseFactor();
      if (right === null) return null;
      if (op === '/') {
        if (right === 0) return null;
        left = left / right;
      } else {
        left = left * right;
      }
      if (!Number.isFinite(left)) return null;
    }
    return left;
  }

  function parseFactor(): number | null {
    if (peek() === '+') {
      consume();
      return parseFactor();
    }
    if (peek() === '-') {
      consume();
      const v = parseFactor();
      return v === null ? null : -v;
    }
    if (peek() === '(') {
      consume();
      const inner = parseExpression();
      if (inner === null || peek() !== ')') return null;
      consume();
      return inner;
    }
    const start = pos;
    let seenDot = false;
    while (pos < normalized.length) {
      const ch = normalized[pos];
      if (ch >= '0' && ch <= '9') {
        pos++;
      } else if (ch === '.' && !seenDot) {
        seenDot = true;
        pos++;
      } else {
        break;
      }
    }
    if (pos === start) return null;
    const token = normalized.slice(start, pos);
    if (token === '.') return null;
    const num = Number(token);
    return Number.isFinite(num) ? num : null;
  }

  const result = parseExpression();
  if (result === null || pos !== normalized.length) return null;
  const roundedPaisa = Math.round(result * 100);
  if (roundedPaisa <= 0 || roundedPaisa > maxAmountPaisa) return null;
  return roundedPaisa / 100;
}

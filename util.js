"use strict";
function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function plural(n, one, few, many) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
  return many;
}

function shuffle(arr) {
  const newArr = [...arr];
  for (let i = newArr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [newArr[i], newArr[j]] = [newArr[j], newArr[i]];
  }
  return newArr;
}

function pct(w, p) {
  if (p === 0) return 0;
  return Math.round((w / p) * 100);
}

function seedOrder(n) {
  let res = [0];
  while (res.length < n) {
    const m = res.length * 2;
    const next = [];
    for (let i = 0; i < res.length; i++) {
      const x = res[i];
      next.push(x);
      next.push(m - 1 - x);
    }
    res = next;
  }
  return res.slice(0, n);
}

function snakeOrder(n, size) {
  const g = n / size;
  const out = new Array(n);
  for (let s = 0; s < n; s++) {
    const row = Math.floor(s / g);
    let c = s % g;
    const group = row % 2 === 0 ? c : g - 1 - c;
    out[group * size + row] = s;
  }
  return out;
}

function rrRounds(n) {
  return n % 2 === 0 ? n - 1 : n;
}

function rrPair(n, r, i) {
  const m = n % 2 === 0 ? n : n + 1;
  let a, b;
  if (i === 0) {
    a = m - 1;
    b = r;
  } else {
    a = (r + i) % (m - 1);
    b = (r - i + (m - 1)) % (m - 1);
  }
  if (a >= n || b >= n) return null;
  if ((r + i) % 2 !== 0) {
    [a, b] = [b, a];
  }
  return [a, b];
}

function fileSafe(s) {
  const cleaned = s.replace(/[^\p{L}\d\s\-_]/gu, '').trim();
  if (cleaned === "") return "turnir";
  return cleaned.substring(0, 40);
}

// 받침 유무로 조사를 고릅니다. 예: josa('느루', '와', '과') → 와
export function josa(word: string, open: string, closed: string) {
  const code = word.charCodeAt(word.length - 1);
  if (Number.isNaN(code) || code < 0xac00 || code > 0xd7a3) return open;
  return (code - 0xac00) % 28 === 0 ? open : closed;
}

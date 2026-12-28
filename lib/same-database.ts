/** Whether two connection strings reach the same database. Neon's pooled and direct addresses count as one. */
export function sameDatabase(a: string, b: string): boolean {
  const place = (url: string) => {
    const { hostname, port, pathname } = new URL(url);
    return [hostname.replace("-pooler.", "."), port || "5432", pathname].join("|");
  };
  return place(a) === place(b);
}

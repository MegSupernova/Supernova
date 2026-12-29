export const to = (path: string) =>
  import.meta.env.BASE_URL.replace(/\/$/, "") + path;

/** Remembers which page a logged-out person asked for, so they land there after logging in. */
export const WANTED = "wanted";

/** Only our own member pages, so a changed cookie can't send anyone to another website. */
export const isMemberPage = (path: string) => /^\/(rooms|chats|post|profile)(?=$|[/?])/.test(path) && !path.includes("\\");

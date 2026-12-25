import { formatPublicNumber } from "@/lib/i18n/presentation";

/** "1 vote", "1,204 votes". */
export const plural = (count: number, one: string, many = `${one}s`): string => `${formatPublicNumber(count)} ${count === 1 ? one : many}`;

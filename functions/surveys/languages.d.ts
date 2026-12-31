export type Language = { code: string; /** In English. */ name: string; /** In the language itself. */ own: string; /** The page's own words are ours (src/surveys/words). */ page?: boolean; rtl?: boolean };
export const LANGUAGES: Language[]; export const MOST_LANGUAGES: number;
export const isLanguage: (code: unknown) => boolean; export const languageName: (code: string) => string; export const ownName: (code: string) => string;
export const hasPage: (code: string) => boolean; export const dirOf: (code: string) => 'rtl' | 'ltr';
export const pairOf: (view: string | undefined) => [string, string | undefined];
export const viewWords: (view: string, name?: (code: string) => string) => string;
export function firstOf(codes: string[], asked: readonly string[] | undefined): string;
export function looksEnglish(text: string): boolean;
export const openLanguages: Set<string>; export const isOpen: (code: string) => boolean;

// Whether teachers who never chose get “ELT Suite news and tips”. The owner's decision, and this is the only place it is made.
// false: nobody gets them until they switch them on. A teacher's own choice always wins over this.
export const NEWS_UNLESS_SAID = false;
export const wantsNews = (profile) => (typeof profile?.news?.on === 'boolean' ? profile.news.on : NEWS_UNLESS_SAID);

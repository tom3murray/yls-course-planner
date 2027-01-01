// The domain types a student chose in the builder, as topics with the classes of the coming term. The builder and the replacements under Bidding both read them here, and the filter on Courses finds the same classes.
import { DOMAINS } from './search.js';

/** keys: ['tax', 'criminal']. S: makeSearch(D). -> [{key, word, crns: the closest first}]. */
export const topicsOf = (keys, { D, S }) => DOMAINS.filter(([k]) => keys?.includes(k)).map(([key, word]) => ({ key, word, crns: (S.offerings(D.next, word) ?? []).map((o) => o.crn) }));

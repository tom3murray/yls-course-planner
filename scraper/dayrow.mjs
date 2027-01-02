// What one row of Yale's academic calendar says about classes on its days. What is understood is taken out of its words piece by piece, and what is left decides:
// a row that is not understood to the end changes nothing, and goes to the owner in its own words (calendar.mjs, yearly.mjs).
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], WD = '(mon|tues|wednes|thurs|fri)day(?:[’\']?s|s[’\'])?', BREAK = '(?:break|recess)', SEASON = '(?:thanksgiving|fall|autumn|winter|spring|october|november|mid-?term)';
const hour = (half) => String.raw`(?:,? (?:at )?\d{1,2}(?::\d\d)? ?[${half}]\.? ?m\b\.?)?`, re = (s, f = 'gi') => new RegExp(s, f);
const ALL = '(?:all |the |law school )*', KNOWN = re(String.raw`\b(?:(?:fall|spring) term|classes),? (?:begins?|resumes?)\b${hour('a')}|\b(?:(?:fall|spring) term|classes),? ends?\b${hour('p')}|\b${SEASON} ${BREAK} ends?\b${hour('ap')}|\b(?:first|last) day of class(?:es)?\b${hour('ap')}|\badd[\/ -]drop (?:period )?(?:opens|begins|closes|ends)\b${hour('ap')}`);
const LEAVES = re(String.raw`\b(${SEASON}) ${BREAK} begins?\b(?:,? (?:at )?(\d{1,2})(?::(\d\d))? ?p\.? ?m\b\.?)?`, 'i');
const OFF = re(String.raw`\b(?:no (?:law school )?class(?:es)?(?: (?:will )?(?:meet|be held|are held|held|in session))?|${ALL}classes (?:do|will|are) not (?:meet|be held|held|in session)|${ALL}classes (?:(?:are|will be) )?(?:cancell?ed|suspended)|(?:the )?(?:yale )?(?:law school|university|school) (?:(?:is|will be) )?closed|${SEASON} ${BREAK}(?! (?:begin|end|start))|thanksgiving holidays?)\b`);
const SWAP = re(String.raw`\b(?:only )?${WD} classes (?:will )?meet\b|\b(?:${ALL}classes )?(?:(?:will )?(?:follow|meet|run)s?(?: on| according to)? )?(?:an? |the )?${WD} (?:class )?schedule\b`);
const MEETS = re(String.raw`\b${ALL}classes (?:will |do |are )?(?:meet|be held|held|in session)(?: as (?:usual|scheduled))?\b`);
/** Said for another group than J.D. students. */
export const OTHERS = /\bLL\.? ?M|J\.? ?S\.? ?D|M\.? ?S\.? ?L|ph\.? ?d|graduate (student|program)|exchange|visiting|transfer student|orientation/i;
// A part of the day or of the classes, another school, or a "not": then the row does not say that nobody has class.
const PART = /\d ?[ap]\.? ?m\b|\d:\d\d|\b(?:noon|midnight|mornings?|afternoons?|evenings?|nights?|before|after|until|till|from|starting|through|except|unless|only|some|most|many|first[- ]year|[123]Ls?|upper|sections?|clinics?|seminars?|small groups?|yale college|undergraduates?|not|no|may|might|tentative\w*|optional|(?:sun|mon|tues|wednes|thurs|fri|satur)days?|(?:mon|tues?|wed|thurs?|fri)\b\.?|remote\w*|online|zoom|class\w*|make-?up|follow\w*|schedule)\b/i;
// Rows that never touch a class. Nobody is asked about them.
const HARMLESS = /\b(?:regist(?:er|ration)|deadlines?|due|last day|first day to|add\/drop|bid(?:s|ding)?|enrollment|grad(?:es?|ing)|commencement|convocation|ceremon\w*|graduation|reunion|alumn\w+|parents|famil(?:y|ies)|admitted|lectures?|applications?|interview\w*|degrees?|petitions?|tuition)\b/i, TOUCHES = /\b(?:no|not|cancell?ed|suspended|closed|break|recess|holiday)\b|\bclasses (?:will|do|are|begin|end|resume|meet)|\bday schedule/i;

/** -> {off: no classes, swap: the weekday whose classes meet, leaves: a recess begins that evening {name, at: minutes or null}, ends: a recess is over, unsure: it says something else or more}. */
export function readRow(what) {
  const text = what.replace(/[\s\u00a0]+/g, ' ').trim(), l = LEAVES.exec(text), leaves = l && { name: l[1].toLowerCase(), at: l[2] ? ((+l[2] % 12) + 12) * 60 + +(l[3] ?? 0) : null }, out = { leaves, ends: /classes,? resume|(?:break|recess) ends/i.test(text) };
  let rest = text.replace(KNOWN, ' ').replace(LEAVES, ' '); const has = (r) => { const was = rest; rest = rest.replace(r, ' '); return rest !== was; };
  const days = [...new Set([...rest.matchAll(SWAP)].map((m) => DAYS.indexOf((m[1] ?? m[2]).slice(0, 3).toLowerCase())))]; rest = rest.replace(SWAP, ' ');
  const off = has(OFF), meets = has(MEETS), part = PART.test(rest), others = OTHERS.test(rest);
  if (off || days.length) return part || others || meets || off + days.length > 1 ? { ...out, unsure: true } : off ? { ...out, off } : { ...out, swap: days[0] };
  return { ...out, unsure: (!!leaves && leaves.at === null) || (/\p{L}/u.test(rest) && !others && (meets ? part : !HARMLESS.test(rest) || TOUCHES.test(rest))) };
}

const CERTIFY = /(?:certif\w*|writing requirements?|analytic writing|substantial papers?|first papers?)\b.*\b(?:deadline|due|last day|must be)\b|\b(?:deadline|due|last day)\b.*\b(?:certif|writing requirement|analytic writing|substantial paper|first paper)/i, summer = (r) => /-0[678]-/.test(r.a) && CERTIFY.test(r.what);
/** "Fifth-term certification deadline for rising third-year students": the day by which the first of the two papers must be certified. rows, lost: the rows with and without a sound date -> {day, odd: rows that seem to speak of it, when they give no single day}. */
export function certifyDay(rows, lost) {
  const l = [...new Set(rows.filter((r) => summer(r) && !r.bare && r.a === r.b && /(?:fifth|5th)[- ](?:term|semester)|rising (?:third|3)/i.test(r.what)).map((r) => r.a))]; return l.length === 1 ? { day: l[0], odd: [] } : { odd: [...rows, ...lost].filter(summer) };
}

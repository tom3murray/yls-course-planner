// What a schedule is finished with: exams, classes where the student may write a paper instead, and papers. Each class is counted in one way,
// and the builder's cards, Compare and the calendar all ask here, so that no page calls "exam or paper" an exam.
import { examsOf, hasExam } from './schedule.js';

/** The student may write a paper in the place of the exam. */
export const eitherWay = (o) => hasExam(o) && /paper option/i.test(o.ev ?? '');
/** An exam nothing can replace. */
export const mustSit = (o) => hasExam(o) && !eitherWay(o);
/** How many exams these classes have: one with a midterm has two, and one whose date is not posted has one. */
export const examCount = (list) => list.reduce((k, o) => k + (hasExam(o) ? examsOf(o).length || 1 : 0), 0);
/** A paper that is asked for, short ones and those beside an exam too. */
export const mustWrite = (o) => /paper/i.test(o.ev ?? '') && !eitherWay(o);
/** The catalog says something here that is neither, or the site could not read it. Then there may be an exam. */
const unsure = (o) => !!o.ev && !hasExam(o) && !/paper|not applicable/i.test(o.ev);
/** [[1, 'exam'], [2, 'exam or paper']], and [['No', 'exams']] when there is neither. papers: count those as well.
 *  write: the numbers of the classes where the student is to write the paper in the place of the exam. They are papers: [5, 'papers (choose the paper in 2)']. */
export function workCount(list, papers, write) {
  const k = (f) => list.filter(f).length, w = k((o) => eitherWay(o) && write?.includes(o.crn)), [e, x, p] = [examCount(list.filter(mustSit)), k(eitherWay) - w, k(mustWrite) + w];
  return [e ? [e, e === 1 ? 'exam' : 'exams'] : !x && ['No', list.some(unsure) ? 'exams that we know of' : 'exams'], x && [x, 'exam or paper'], (papers || w > 0) && p && [p, `paper${p === 1 ? '' : 's'}${w ? ` (choose the paper${p === 1 ? '' : ` in ${w}`})` : ''}`]].filter(Boolean);
}
/** "1 exam, 2 exam or paper" */
export const workLine = (list, papers, write) => workCount(list, papers, write).map((x) => x.join(' ')).join(', ');
/** The numbers of the classes where the student writes the paper, as kept with schedule i of a term, or with the one in use. */
export const paperOf = (state, term, i) => { const x = state.sched?.[term]; return x?.list[i ?? x.active]?.paper ?? []; };

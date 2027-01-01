// What a schedule is finished with: exams, classes where the student may write a paper instead, and papers. Each class is counted in one way,
// and the builder's cards, Compare and the calendar all ask here, so that no page calls "exam or paper" an exam.
import { hasExam } from './schedule.js';

/** The student may write a paper in the place of the exam. */
export const eitherWay = (o) => hasExam(o) && /paper option/i.test(o.ev ?? '');
/** An exam nothing can replace. */
export const mustSit = (o) => hasExam(o) && !eitherWay(o);
/** A paper that is asked for, short ones and those beside an exam too. */
export const mustWrite = (o) => /paper/i.test(o.ev ?? '') && !eitherWay(o);
/** [[1, 'exam'], [2, 'exam or paper']], and [['No', 'exams']] when there is neither. papers: count those as well. */
export function workCount(list, papers) {
  const k = (f) => list.filter(f).length, [e, x, p] = [k(mustSit), k(eitherWay), k(mustWrite)];
  return [e ? [e, e === 1 ? 'exam' : 'exams'] : !x && ['No', 'exams'], x && [x, 'exam or paper'], papers && p && [p, p === 1 ? 'paper' : 'papers']].filter(Boolean);
}
/** "1 exam, 2 exam or paper" */
export const workLine = (list, papers) => workCount(list, papers).map((x) => x.join(' ')).join(', ');

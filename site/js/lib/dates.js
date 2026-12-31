// The official YLS calendar of each term. Used by the week (exam period) and the calendar file.
const BULLETIN = 'https://law.yale.edu/sites/default/files/area/department/academic-affairs/documents/';
// Official YLS calendar. noClass: weekdays with no classes. swaps: [date, weekday whose classes meet]. recess: evening it starts. exams: first and last day of the examination period.
export const TERM_DATES = {
  '202603': { start: '2026-08-25', end: '2026-12-01', exams: ['2026-12-09', '2026-12-22'], noClass: ['2026-09-07', '2026-10-12', '2026-11-03', '2026-11-25', '2026-11-26', '2026-11-27'], swaps: [['2026-09-04', 1], ['2026-12-01', 5]], source: BULLETIN + '26-27calendar.pdf' },
  '202701': { start: '2027-01-19', end: '2027-04-26', exams: ['2027-05-05', '2027-05-19'], noClass: ['2027-03-15', '2027-03-16', '2027-03-17', '2027-03-18', '2027-03-19'], swaps: [], recess: ['2027-03-12', 1080], source: BULLETIN + '26-27calendar.pdf' },
  '202703': { start: '2027-08-25', end: '2027-11-30', exams: ['2027-12-08', '2027-12-22'], noClass: ['2027-09-06', '2027-10-11', '2027-11-24', '2027-11-25', '2027-11-26'], swaps: [['2027-09-03', 1], ['2027-11-30', 5]], source: BULLETIN + '27-28calendar.pdf' },
  '202801': { start: '2028-01-18', end: '2028-04-24', exams: ['2028-05-03', '2028-05-17'], noClass: ['2028-03-13', '2028-03-14', '2028-03-15', '2028-03-16', '2028-03-17'], swaps: [], recess: ['2028-03-10', 1080], source: BULLETIN + '27-28calendar.pdf' },
};

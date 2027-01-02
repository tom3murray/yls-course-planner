// The work that a test itself did so far, in ms. On a busy computer the wall clock also counts what others do, and a good version would not be published.
export const cpu = () => { const { user, system } = process.cpuUsage(); return (user + system) / 1000; };

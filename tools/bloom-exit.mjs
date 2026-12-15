/* tools/bloom-exit.mjs — the one way a bloom tool ends its run.

   WHY THIS EXISTS. When a tool's output goes to a pipe (a CI log is a pipe,
   so is `node tool | tee log`), Node writes it asynchronously. process.exit()
   does not wait for those writes: whatever is still buffered is dropped. A
   gate that prints a long report and then exits can therefore lose the end
   of its own report, and the end is where the verdict is. It happened on
   #220 (both STL gates) and again on #620 (the frozen byte gate's log
   stopped at row 772 of 1,685 and never printed PASS).

   WHAT IT DOES. flushAndExit(code) waits until stdout and stderr have handed
   everything they hold to the operating system, then exits with `code`. It
   does that by queueing a zero-length write behind whatever is buffered and
   waiting for that write's callback. If nothing is buffered it exits at once.

   HOW TO USE IT. `await flushAndExit(code)` at top level or inside an async
   function, in place of process.exit(code). One helper for every tool: do
   not copy it into a tool. `node tools/verify-bloom-exit.mjs` checks that.

   WHAT IT DOES NOT COVER.
     - An uncaught exception, or a process killed by a signal or a timeout:
       nothing here runs then.
     - process.exitCode with a natural exit: Node drains by itself in that
       case, so those tools need nothing.
     - A reader that stops reading (`| head`): the pipe closes, the write
       fails, and Node ends the process on EPIPE as it always did.
     - Output a CHILD process wrote: a child drains (or not) by its own exit.
     - The order of stdout against stderr in a combined log. Each stream is
       complete; they can still interleave.
   It imports nothing and does nothing at import time. */

export async function flushAndExit(code) {
  for (const st of [process.stdout, process.stderr]) {
    if (st.writableLength) await new Promise((res) => st.write('', res));
  }
  process.exit(code);
}

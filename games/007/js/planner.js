"use strict";

function createTwistPlanner(session, changed) {
  const WORKER_TIMEOUT_MS = 8000;
  let worker = null, workerURL = null;
  let deadline = null, pendingTicket = null;

  function clearDeadline() {
    if (deadline !== null) window.clearTimeout(deadline);
    deadline = pendingTicket = null;
  }

  function release() {
    clearDeadline();
    if (worker) worker.terminate();
    if (workerURL) URL.revokeObjectURL(workerURL);
    worker = workerURL = null;
  }
  function accept(ticket, moves) {
    if (session.receiveSolution(ticket, moves)) {
      clearDeadline();
      changed();
    }
  }
  function useHistory(ticket) {
    if (session.mode === "planning" && ticket === session.ticket) {
      accept(ticket, TwistCube.inverseSequence(session.history));
    }
  }
  function connect() {
    workerURL = URL.createObjectURL(new Blob([TwistSolver.workerSource()], { type: "text/javascript" }));
    const localWorker = new Worker(workerURL);
    worker = localWorker;
    worker.onmessage = ({ data }) => {
      if (localWorker !== worker || session.mode !== "planning") return;
      if (!Number.isInteger(data?.ticket)) { useHistory(session.ticket); return; }
      if (data.ticket !== session.ticket) return;
      if (data.error) { useHistory(data.ticket); return; }
      try { accept(data.ticket, data.moves); }
      catch { useHistory(data.ticket); }
    };
    worker.onerror = worker.onmessageerror = event => {
      event.preventDefault();
      if (localWorker !== worker) return;
      release();
      useHistory(session.ticket);
    };
  }
  function request() {
    const job = session.requestSolve();
    if (!job) return;
    changed();
    try {
      if (!worker) connect();
      pendingTicket = job.ticket;
      deadline = window.setTimeout(() => {
        // A queued callback from an older request must never touch a new cube.
        if (pendingTicket !== job.ticket) return;
        if (session.mode !== "planning" || session.ticket !== job.ticket) {
          clearDeadline();
          return;
        }
        release();
        useHistory(job.ticket);
      }, WORKER_TIMEOUT_MS);
      worker.postMessage(job);
    } catch {
      release();
      useHistory(job.ticket);
    }
  }
  return { release, request };
}

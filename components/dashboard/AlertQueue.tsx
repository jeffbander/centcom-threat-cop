"use client";

import { unackedAlerts } from "@/lib/alertQueue";
import { useDashboard } from "./DashboardContext";
import { useAlarm } from "./AlarmContext";

function formatQueueTime(at: number): string {
  return new Date(at).toISOString().slice(11, 19) + "Z";
}

export function AlertQueue() {
  const {
    alertQueue,
    queueOpen,
    setQueueOpen,
    acknowledgeAlert,
    acknowledgeAll,
  } = useAlarm();
  const { requestMapFocus } = useDashboard();
  const pending = unackedAlerts(alertQueue);

  if (!queueOpen && pending.length === 0 && alertQueue.length === 0) {
    return null;
  }

  return (
    <section className="gsm-alert-queue" aria-label="Alert queue">
      <div className="gsm-alert-queue-head">
        <p className="gsm-alert-queue-title">
          Alert queue
          <span>
            {pending.length} open · {alertQueue.length} total
          </span>
        </p>
        <div className="gsm-alert-queue-actions">
          {pending.length > 0 ? (
            <button type="button" onClick={acknowledgeAll}>
              Ack all
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setQueueOpen(!queueOpen)}
            aria-expanded={queueOpen}
          >
            {queueOpen ? "Hide" : "Show"}
          </button>
        </div>
      </div>
      {queueOpen ? (
        alertQueue.length === 0 ? (
          <p className="gsm-alert-queue-empty">No live or launch-watch alerts.</p>
        ) : (
          <ul className="gsm-alert-queue-list gsm-scroll">
            {alertQueue.map((item) => (
              <li
                key={item.id}
                className={`gsm-alert-queue-item${
                  item.acknowledged ? " is-acked" : ""
                } gsm-alert-queue-${item.level}`}
              >
                <button
                  type="button"
                  className="gsm-alert-queue-body"
                  onClick={() => {
                    if (
                      item.latitude != null &&
                      item.longitude != null
                    ) {
                      requestMapFocus(item.latitude, item.longitude, 7);
                    }
                  }}
                >
                  <span className="gsm-alert-queue-meta">
                    {formatQueueTime(item.at)} ·{" "}
                    {item.source === "watch" ? "Launch watch" : "Live"} ·{" "}
                    {item.level}
                    {item.acknowledged ? " · acked" : ""}
                  </span>
                  <span className="gsm-alert-queue-item-title">{item.title}</span>
                  <span className="gsm-alert-queue-detail">{item.detail}</span>
                </button>
                {!item.acknowledged ? (
                  <button
                    type="button"
                    className="gsm-alert-queue-ack"
                    onClick={() => acknowledgeAlert(item.id)}
                  >
                    Ack
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )
      ) : pending.length > 0 ? (
        <p className="gsm-alert-queue-empty">
          {pending.length} unacked alert{pending.length === 1 ? "" : "s"}
        </p>
      ) : null}
    </section>
  );
}

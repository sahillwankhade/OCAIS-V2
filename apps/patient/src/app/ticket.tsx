import { common, localize } from "./copy";
import { Icon } from "./icons";
import { usePatient } from "./preferences";

export function QueueTicket() {
  const {
    prefs: { locale },
  } = usePatient();
  const c = common(locale);
  const t = localize(locale);
  return (
    <div className="ticket-scene">
      <svg
        data-decorative
        viewBox="0 0 650 510"
        aria-hidden="true"
        className="route-art"
        fill="none"
      >
        <path
          d="M-60 370H55Q97 370 97 414T143 458H510Q580 458 580 388V140Q580 58 525 58H308Q249 58 249 109V224"
          stroke="#a2c8af"
          strokeWidth="3"
          strokeDasharray="7 9"
          strokeLinecap="round"
        />
        <path
          d="M184 130H78Q38 130 38 170V241Q38 281 78 281H356Q398 281 398 240V219Q398 183 441 183H730"
          stroke="#a2c8af"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <g stroke="#3c765b" strokeWidth="3" fill="#f7f7f2">
          <circle cx="38" cy="203" r="7" />
          <circle cx="580" cy="316" r="7" />
          <circle cx="450" cy="458" r="7" />
        </g>
        <g className="route-pin" fill="#205e46" transform="translate(580,58)">
          <path d="M-25 0a25 25 0 0 1 50 0q0 14-25 40Q-25 14-25 0Z" />
          <path
            d="M-10 0h20M0-10v20"
            stroke="white"
            strokeWidth="5"
            strokeLinecap="round"
          />
        </g>
      </svg>
      <figure className="paper">
        <figcaption>
          <span>
            <Icon name="ticket" size={24} /> {c.wait}
          </span>
          <small>{c.sample}</small>
        </figcaption>
        <div className="queue-illustration">
          <div className="ticket-numbers">
            <div>
              {c.calling}
              <b>042</b>
            </div>
            <div>
              {c.ticket}
              <b>046</b>
            </div>
          </div>
          <div className="ticket-track" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((n) => (
              <i key={n} />
            ))}
          </div>
          <p>{t("3 tokens in between", "बीच में 3 टोकन", "मध्ये 3 टोकन")}</p>
        </div>
        <div className="ticket-stub">
          <Icon name="pin" size={20} />
          {c.cabin}
          <svg
            width="106"
            height="30"
            viewBox="0 0 106 30"
            aria-hidden="true"
            data-decorative
          >
            {[
              1, 5, 8, 13, 19, 22, 26, 33, 37, 40, 45, 51, 55, 62, 67, 70, 76,
              81, 87, 92, 96, 102,
            ].map((x, i) => (
              <rect
                key={x}
                x={x}
                width={[2, 1, 3, 2, 1, 2, 4][i % 7]}
                height="30"
                fill="currentColor"
              />
            ))}
          </svg>
        </div>
      </figure>
    </div>
  );
}

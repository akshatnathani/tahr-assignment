export function Ticket() {
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
      <g transform="rotate(-18 17 17)">
        <path
          fill="currentColor"
          d="M2 9Q2 6 5 6H29Q32 6 32 9V14A3 3 0 0 0 32 20V25Q32 28 29 28H5Q2 28 2 25V20A3 3 0 0 0 2 14Z"
        />
        <path stroke="white" strokeWidth="2" strokeDasharray="3 2" d="M23 7V27" />
        <path fill="white" d="m13.5 10 2 5 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1Z" />
      </g>
    </svg>
  );
}

export function Concert() {
  return (
    <svg className="concert" viewBox="0 0 520 240" fill="none" aria-hidden="true">
      <circle cx="334" cy="145" r="114" fill="#ff996a" />
      <path fill="#b4a6ff" d="M0 240Q112 123 239 155T520 104V240Z" />
      <path fill="#8064ef" d="M55 240Q154 142 300 170T520 133V240Z" />
      <g fill="#372477">
        <path d="M178 162V87Q303 0 428 87V162H414V93Q303 21 192 93V162Z" />
        <path d="M195 96Q303 27 411 96V164H195Z" />
        <path d="M158 162H447V183H158Z" />
      </g>
      <path d="m220 86 12-6 85 82h-66zm166 0-12-6-85 82h66Z" fill="#947aff" />
      <path d="m296 65 14 0 24 97h-62Z" fill="#ffe195" />
      <g fill="#24164e">
        <circle cx="304" cy="114" r="8" />
        <path d="m289 162 4-35-18-15-7-20 5-2 9 18 17 12h11l17-13 9-19 5 2-7 22-18 16 4 34Z" />
        {[204, 373].map((x) => (
          <g key={x}>
            <rect x={x} y="114" width="29" height="48" rx="3" />
            <circle cx={x + 14} cy="145" r="10" stroke="#9076ee" strokeWidth="3" />
            <circle cx={x + 14} cy="124" r="4" fill="#9076ee" />
          </g>
        ))}
      </g>
      {[0, 1].map((row) => (
        <g key={row} fill={row ? "#231749" : "#5335b3"}>
          {Array.from({ length: 17 }, (_, i) => {
            const x = 76 + i * 29 + row * 10;
            const y = 185 + ((i * 31) % 17) + row * 23 + Math.max(0, 155 - x) / 2;
            return (
              <g key={i} transform={`translate(${x} ${y}) rotate(${i % 2 ? 8 : -9})`}>
                <circle r={row ? 13 : 10} />
                <path d="M-20 70V25Q-20 7 0 7T20 25V70Z" />
                {i % 3 === row && (
                  <path
                    stroke="currentColor"
                    style={{ color: row ? "#231749" : "#5335b3" }}
                    strokeWidth="8"
                    strokeLinecap="round"
                    d="M-7 22-26 3-31-26M9 22 28-2 32-19"
                  />
                )}
              </g>
            );
          })}
        </g>
      ))}
      <g fill="#5736d9">
        <path d="M125 64q1 17 17 18-16 1-17 18-1-17-17-18 16-1 17-18M454 28q1 16 16 17-15 1-16 17-1-16-16-17 15-1 16-17" />
        <path d="m145 36 8-4 9 18-8 4zm324 54 17-14 5 6-17 14zM66 141l17-14 5 6-17 14z" />
        <circle cx="202" cy="32" r="5" />
        <circle cx="102" cy="46" r="4" />
      </g>
    </svg>
  );
}

"""Original 120 × 36 ornaments. The title supplies the ivory fill and accent color."""

marks = {
    "chess": """
        <path fill="currentColor" d="M58 1h4v4h4v4h-4v4h-4V9h-4V5h4z
            M43 28h34v3H43zM46 33h28v2H46z"/>
        <path d="M38 9Q51 25 60 12Q69 25 82 9L76 26H44Z"/>
        <path fill="#17171f" d="M60 17l4 4-4 4-4-4z"/>
        <path d="M12 14h7v7h-7zM26 14h7v7h-7zM19 21h7v7h-7zM33 21h6v7h-6z
            M101 14h7v7h-7zM87 14h7v7h-7zM94 21h7v7h-7zM81 21h6v7h-6z"/>
        <path fill="currentColor" d="M2 14h7v7zM118 14h-7v7z"/>
    """,
    "checkers": """
        <path fill="currentColor" d="M42 24q18 9 36 0v5c0 8-36 8-36 0z
            M47 7l8 4 5-10 5 10 8-4-4 9H51z"/>
        <path d="M46 15c-7 8 35 8 28 0 11 4 2 12-14 12s-25-8-14-12Z"/>
        <path d="M10 30h12v-8h12v-8h5v11H27v8H10zM110 30H98v-8H86v-8h-5v11h12v8h17z"/>
        <path fill="currentColor" d="M23 3l2.5 6 6 2-6 2-2.5 6-2.5-6-6-2 6-2Z
            M97 3l2.5 6 6 2-6 2-2.5 6-2.5-6-6-2 6-2Z"/>
    """,
    "hnefatafl": """
        <path d="M43 4h37q-7 8-2 16H41q5-8 2-16Z"/>
        <path fill="#17171f" d="M50 4h6q-3 8-1 16h-6q-2-8 1-16ZM65 4h6q-4 8-1 16h-6q-3-8 1-16Z"/>
        <path fill="currentColor" d="M58 1h4v22h-4zM15 11l10-4-3-5q9 1 10 13q2 8 13 8h30q11 0 13-8
            q1-12 10-13l-3 5 10 4-2 4-9-2Q91 35 70 35H50Q29 35 26 13l-9 2Z"/>
        <path d="M3 19l17 3 5 5zM117 19l-17 3-5 5Z"/>
        <g fill="#17171f">
            <circle cx="48" cy="28.5" r="3.5"/><circle cx="60" cy="28.5" r="3.5"/>
            <circle cx="72" cy="28.5" r="3.5"/>
        </g>
    """,
    "game-of-the-amazons": """
        <path d="M6 8h16l9 8H15ZM6 28h16l9-8H15ZM20 16h74v4H20z"/>
        <path fill="currentColor" d="M88 8l29 10-29 10 6-10Z
            M45 1Q66 1 76 18Q66 35 45 35L49 31Q62 29 69 18Q62 7 49 5Z"/>
        <path fill="none" stroke="currentColor" stroke-width="2" d="M48 3 32 18 48 33"/>
        <path d="M79 2l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/>
    """,
    "nine-men's-morris": """
        <g stroke="currentColor" stroke-width="2" fill="none">
            <path d="M44 2h32v32H44zM50 8h20v20H50zM56 14h8v8h-8zM60 2v12m0 8v12
                M4 18h52m8 0h52"/>
        </g>
        <circle cx="10" cy="18" r="4"/><circle cx="22" cy="18" r="4"/><circle cx="34" cy="18" r="4"/>
        <circle cx="86" cy="18" r="4"/><circle cx="98" cy="18" r="4"/><circle cx="110" cy="18" r="4"/>
        <path d="M56 18l4-4 4 4-4 4Z"/>
    """,
    "chinese-checkers": """
        <path fill="currentColor" d="M60 1l5 9h11l-5 8 5 8H65l-5 9-5-9H44l5-8-5-8h11Z"/>
        <path fill="#17171f" d="M60 11l6 3.5v7l-6 3.5-6-3.5v-7Z"/>
        <path d="M7 26Q21 1 39 23Q22 9 7 26ZM113 26Q99 1 81 23Q98 9 113 26Z"/>
        <circle cx="60" cy="18" r="3.5"/>
        <g fill="currentColor">
            <circle cx="24" cy="24" r="5"/><circle cx="96" cy="24" r="5"/>
        </g>
    """,
    "go": """
        <path stroke="currentColor" stroke-width="2" fill="none" d="M28 6h64M7 18h106M28 30h64
            M36 2v32M48 2v32M60 2v32M72 2v32M84 2v32"/>
        <g fill="#17171f" stroke="currentColor" stroke-width="1.6">
            <circle cx="48" cy="18" r="5"/><circle cx="72" cy="18" r="5"/>
            <circle cx="60" cy="7" r="5"/><circle cx="60" cy="29" r="5"/>
        </g>
        <circle cx="36" cy="7" r="5"/><circle cx="36" cy="18" r="5"/>
        <circle cx="84" cy="29" r="5"/><circle cx="84" cy="18" r="5"/>
    """,
    "gomoku": """
        <path fill="currentColor" d="M3 18l22-2v4ZM95 1l2 6h-4ZM95 35l-2-6h4Z
            M109 5l-4 7-3-3ZM109 31l-7-4 3-3ZM105 16l13 2-13 2Z"/>
        <g stroke-width="2" stroke="currentColor" fill="#17171f">
            <circle cx="23" cy="18" r="7"/><circle cx="41" cy="18" r="7"/>
            <circle cx="59" cy="18" r="7"/><circle cx="77" cy="18" r="7"/>
        </g>
        <circle cx="95" cy="18" r="8" fill="currentColor"/>
        <path d="M21 14h-3v3zM39 14h-3v3zM57 14h-3v3zM75 14h-3v3zM95 12l1.5 4.5L101 18l-4.5 1.5L95 24l-1.5-4.5L89 18l4.5-1.5Z"/>
    """,
    "janggi": """
        <path fill="currentColor" d="M13 7Q35 12 60 1Q85 12 107 7L99 14H21Z
            M29 17h13v3H29zM78 17h13v3H78zM24 30h19v4H24zM77 30h19v4H77z"/>
        <path d="M32 20h6v8h-6zM82 20h6v8h-6zM55 9h10l8 8v10l-8 8H55l-8-8V17Z"/>
        <path d="M53 15h14v14H53ZM53 15l14 14M67 15 53 29" stroke="#17171f" stroke-width="2" fill="none"/>
    """,
    "gonu": """
        <path fill="none" stroke="currentColor" stroke-width="2.5" d="M51 9h18v18H51Z
            M51 9C41 1 25 11 51 15M69 9C79 1 95 11 69 15M51 27C41 35 25 25 51 21M69 27C79 35 95 25 69 21
            M9 18h102M60 4v28"/>
        <path d="M9 14l5 4-5 4-5-4ZM111 14l5 4-5 4-5-4Z"/>
        <circle cx="51" cy="9" r="4.5"/><circle cx="69" cy="27" r="4.5"/>
        <g fill="#17171f" stroke="currentColor" stroke-width="1.5">
            <circle cx="69" cy="9" r="4.5"/><circle cx="51" cy="27" r="4.5"/>
        </g>
    """,
    "yut-nori": """
        <g transform="rotate(-22 41 19)"><rect x="37" y="5" width="8" height="28" rx="3"/></g>
        <g transform="rotate(-7 54 17)">
            <rect x="50" y="2" width="8" height="30" rx="3" fill="currentColor"/>
            <path d="M52 7l4 7m0-7-4 7m0 5 4 7m0-7-4 7" stroke="#17171f" stroke-width="1.5"/>
        </g>
        <g transform="rotate(8 66 17)"><rect x="62" y="2" width="8" height="30" rx="3"/></g>
        <g transform="rotate(23 79 19)">
            <rect x="75" y="5" width="8" height="28" rx="3" fill="currentColor"/>
            <path d="M77 10l4 6m0-6-4 6m0 5 4 6m0-6-4 6" stroke="#17171f" stroke-width="1.5"/>
        </g>
        <path d="M5 17l23 2 2 4ZM18 27l14-1 2 4ZM115 17l-23 2-2 4ZM102 27l-14-1-2 4Z"/>
    """,
    "alkkagi": """
        <path d="M2 25l32-3v5ZM16 17l21-3-3 5ZM18 32l17-4 2 4Z"/>
        <ellipse cx="47" cy="24" rx="11" ry="9"/>
        <path fill="currentColor" d="M59 2l8 10 8-9-4 12 9 1-10 5 5 10-10-7-6 11 2-15-10-9 11 3Z"/>
        <ellipse transform="rotate(-21 91 12)" cx="91" cy="12" rx="11" ry="8.5"
            fill="#17171f" stroke="currentColor" stroke-width="2"/>
        <path d="M84 13q1-6 10-6ZM83 25l19-6-17 10ZM105 9l13-2-11 6Z"/>
    """,
}

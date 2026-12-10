const TYPE_EMOJIS = {
    announcement: ['📢', '📣', '📰', '✨', '🚀', '💡', '📌'],
    event:        ['🎉', '🎊', '🎈', '🎭', '🗓️', '🥳', '🤝'],
    birthday:     ['🎂', '🎁', '🎈', '🧁', '🥳', '💐'],
    anniversary:  ['🏆', '🥇', '🎖️', '🌟', '🥂', '💎'],
    policy:       ['📋', '📜', '📘', '⚖️', '🛡️', '🗂️'],
    alert:        ['🚨', '⚠️', '🔔', '🛑', '⚡', '📡'],
};

const KEYWORD_EMOJIS = [
    { re: /maint|server|upgrade|downtime|system|deploy/, emoji: '🛠️' },
    { re: /welcome|hire|join|onboard|newcomer/, emoji: '👋' },
    { re: /health|wellness|yoga|fitness|medical|mental/, emoji: '🧘' },
    { re: /townhall|all-hands|meeting|quarter|\bq[1-4]\b|goals/, emoji: '🎙️' },
    { re: /holiday|festival|vacation|break|diwali|christmas/, emoji: '🏖️' },
    { re: /train|workshop|session|webinar|learn|bootcamp/, emoji: '🎓' },
    { re: /award|star|achiever|performer|congrat|win/, emoji: '🌟' },
    { re: /security|password|phishing|urgent|emergency/, emoji: '🔐' },
    { re: /salary|payroll|bonus|appraisal|benefit/, emoji: '💼' },
    { re: /policy|guideline|compliance|attendance|wfh/, emoji: '📜' },
];

/**
 * Pick a distinct contextual emoji for an announcement item based on its
 * content/title keywords, falling back across the type pool without repeats.
 */
export const getDistinctPostEmoji = (item, idx, usedEmojis) => {
    const text = `${item?.title || ''} ${item?.content || ''}`.toLowerCase();
    const matched = KEYWORD_EMOJIS.find(k => k.re.test(text))?.emoji;
    const pool = TYPE_EMOJIS[item?.type] || TYPE_EMOJIS.announcement;
    const candidates = matched ? [matched, ...pool] : pool;
    const picked = candidates.find(e => !usedEmojis.has(e)) || pool[idx % pool.length];
    usedEmojis.add(picked);
    return picked;
};

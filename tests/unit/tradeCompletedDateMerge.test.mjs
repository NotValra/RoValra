import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// tradeCompletedDate.js is a browser module that pulls in the whole extension
// (api, settings, observer, i18n). Instead of faking that entire environment we
// extract the real onTradesList handler from the source and run it in
// isolation, so the test always exercises the shipped code.
const source = readFileSync(
    new URL(
        '../../src/content/features/trading/tradeCompletedDate.js',
        import.meta.url,
    ),
    'utf8',
);

const handler = source.match(/function onTradesList\(event\) \{([\s\S]*?)\n\}/);

assert.ok(handler, 'onTradesList not found in tradeCompletedDate.js');

const runOnTradesList = new Function(
    'tradeList',
    'getResult',
    'requestAnimationFrame',
    'setTimeout',
    'renderRows',
    'event',
    `${handler[1]}
    return tradeList;`,
);

function dispatch(tradeList, trades, previousPageCursor) {
    const resolved = [];
    const nextTradeList = runOnTradesList(
        tradeList,
        (trade) => resolved.push(trade.id),
        () => {},
        () => {},
        () => {},
        { detail: { data: trades, previousPageCursor } },
    );
    return { tradeList: nextTradeList, resolved };
}

const page1 = [
    { id: 1, status: 'Completed' },
    { id: 2, status: 'Completed' },
];
const page2 = [
    { id: 2, status: 'Completed' },
    { id: 3, status: 'Completed' },
];

test('first page replaces the trade list', () => {
    const { tradeList } = dispatch([], page1, undefined);
    assert.deepEqual(
        tradeList.map((trade) => trade.id),
        [1, 2],
    );
});

test('next page does not re-add trades that are already listed', () => {
    const { tradeList } = dispatch(page1, page2, 'cursor-1');
    assert.deepEqual(
        tradeList.map((trade) => trade.id),
        [1, 2, 3],
    );
});

test('next page does not look up results again for listed trades', () => {
    const { resolved } = dispatch(page1, page2, 'cursor-1');
    assert.deepEqual(resolved, [3]);
});

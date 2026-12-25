import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { tokenize, decide, preview, blockingTool, toolName } = require('../src/shared/prompt-intent.js');

test('tokenize: accents, contractions, punctuation and languages without spaces', () => {
  assert.deepEqual(tokenize("Perché l'attrito? Don't stop."), ['perche', 'l', 'attrito', '|', 'do', 'not', 'stop']);
  assert.ok(tokenize('東京と大阪の気候を比較してください').length > 3);
});

const CASES = [
  // Asked for, or left to Gemini and the Skill
  ['visual', 'Plot sin(x)'],
  ['visual', 'Translate the regions into a table'],
  ['visual', "I don't need text, make a chart of these sales"],
  ['visual', 'No charts please, but a table is fine'],
  ['visual', 'Write a function for f(x) = x^2 and plot it'],
  ['default', 'Verifica se questa formula è corretta per favore'],
  ['default', 'Create an image classifier in Python and explain it'],
  ['default', 'Write a merge sort function and explain how it works'],
  ['default', 'What do you know about me? Use my personal context.'],
  ['default', 'Plan my exam: algebra in 14 days, 2 hours a day'],
  ['default', '東京と大阪の気候を比較してください'],
  ['default', 'Summarise ' + 'the long article '.repeat(40) + 'quiz ' + 'and more pasted words '.repeat(40)],
  // Left alone
  ['plain-text', "Explain gravity but don't use any charts or tables"],
  ['plain-text', 'Spiegami la gravità senza usare grafici'],
  ['plain-text', 'Draw a small cat in ASCII art.'],
  ['quiz', 'Quiz me on the French Revolution'],
  ['quiz', 'Fammi una verifica sulle derivate'],
  ['quiz', 'Make 20 flashcards about the cell'],
  ['media', 'Please create a realistic picture of a red fox'],
  ['media', "Crea un'immagine di un gatto blu"],
  ['media', 'Generate a short video of a sunrise'],
  ['short', 'What is 2+2?'],
  ['small-talk', 'Thank you so much, that is perfect'],
  ['short-answer', 'What is the difference between affect and effect? Answer in two sentences.'],
  ['text-task', 'Can you please translate this paragraph to French'],
  ['text-task', 'Puoi scrivere una email al professore di fisica'],
  ['code', 'Write a Python function that removes duplicate rows from a list'],
  ['explicit', 'Compare these laptops @inline-ui please'],
  // A word only counts in its role: a question about videos is not a request for one
  ['default', 'How can I make a good video for my channel?'],
  ['default', 'How should I prepare for a quiz night I am hosting for 30 people?'],
  ['default', 'Prove that two lines are parallel'],
  ['visual', 'No entiendo este gráfico, explícamelo'],
  ['visual', 'I never understood tables of integrals, explain them'],
  ['visual', 'ciao che fai mostralo visuale'],
  ['visual', 'Write an essay about inflation with a chart of the last ten years'],
  ['text-task', 'Write an email about our new dashboard and table prices'],
  ['text-task', 'Translate "the table is broken" to Italian'],
  ['text-task', 'Fix the grammar in this paragraph: me and him goes to school'],
  ['code', 'Write a SQL query that joins two tables'],
  ['command', 'Remind me to call mom at 6pm'],
  ['default', 'Remind me how photosynthesis works'],
  ['quick-fact', 'What does ubiquitous mean?'],
  ['plain-text', 'Erkläre Rekursion ohne Diagramme'],
  ['media', 'Crée une image de chat bleu']
];

for (const [reason, text] of CASES) {
  test(`decide: ${reason} — ${text.slice(0, 60)}`, () => {
    const res = decide(text);
    assert.equal(res.reason, reason);
    assert.equal(res.apply, reason === 'visual' || reason === 'default');
  });
}

test('decide: a selected Gemini tool pauses Auto-UI, except Search', () => {
  const text = 'Compare the main causes of the French Revolution';
  for (const tool of ['canvas', 'deep_research', 'image_create', 'movie', 'music', 'guided_learning', 'something_new']) {
    assert.deepEqual(decide(text, [tool]), { apply: false, reason: 'tool' });
  }
  assert.equal(decide(text, ['search']).apply, true);
  assert.equal(blockingTool(['search', 'canvas']), 'canvas');
  assert.equal(toolName('something_new'), 'the selected tool');
});

// `widgets` and `plain` are requests in six languages with the right answer for each. `known` are
// wrong today: move one to its list when a change fixes it.
test('decide: agrees with the prompt collection', () => {
  const sets = JSON.parse(readFileSync(new URL('./fixtures/auto-ui-prompts.json', import.meta.url), 'utf8'));
  const wrong = [
    ...sets.widgets.filter((p) => !decide(p).apply),
    ...sets.plain.filter((p) => decide(p).apply)
  ].map((p) => `${decide(p).reason}: ${p}`);
  assert.deepEqual(wrong, []);
});

test('decide: a request around pasted text counts, the pasted text does not', () => {
  const pasted = 'The committee discussed the quiz, the chart and an image at length. '.repeat(30);
  const filler = 'The committee met on Tuesday and discussed the budget at length. '.repeat(10);
  assert.equal(decide(`${filler}${pasted}${filler}Compare the two proposals above`).reason, 'default');
  assert.equal(decide('Translate this:\nThe chart shows a table of values').reason, 'text-task');
});

test('preview: says whether widgets are coming, and why, for every reason', () => {
  assert.equal(preview('  '), null);
  assert.deepEqual(preview('Quiz me on the French Revolution'), { widgets: false, detail: 'No widgets: Gemini has its own quizzes' });
  assert.equal(preview('Compare these laptops', ['canvas']).detail, 'No widgets: Canvas is selected');
  const samples = [...CASES.map(([, text]) => text), 'What does this do?\n```\nx = 1\n```'];
  for (const text of samples) {
    const { apply, reason } = decide(text);
    const { widgets, detail } = preview(text);
    assert.ok(detail, `${reason} has a text`);
    assert.equal(widgets, apply || reason === 'explicit', text);
    assert.equal(/^No widgets/.test(detail), !widgets, detail);
  }
});

test('decide: agrees with the live test prompts', () => {
  const raw = JSON.parse(readFileSync(new URL('./live/prompts.json', import.meta.url), 'utf8'));
  for (const p of Array.isArray(raw) ? raw : raw.prompts) {
    const none = Array.isArray(p.expect) && p.expect.length === 0;
    assert.equal(decide(p.prompt).apply, !none, `${p.id}: ${decide(p.prompt).reason}`);
  }
});

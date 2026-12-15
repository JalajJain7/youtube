// Test for Issue #4570: keyboard shortcut to skip the sponsor or intro segment playing now

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = (...parts) => fs.readFileSync(path.join(__dirname, '../..', ...parts), 'utf8');

function loadPlayer () {
	const noop = () => {};
	const element = () => ({style: {}, classList: {add: noop, remove: noop, toggle: noop}, setAttribute: noop, appendChild: noop, addEventListener: noop, remove: noop});
	const context = {
		ImprovedTube: {storage: {}},
		document: {
			querySelector: () => null,
			querySelectorAll: () => [],
			getElementById: () => null,
			addEventListener: noop,
			createElement: element,
			body: element(),
			head: element(),
			documentElement: element()
		},
		location: {pathname: '/watch', search: '', href: 'https://www.youtube.com/watch?v=x'},
		window: {addEventListener: noop},
		console,
		setTimeout: noop,
		clearTimeout: noop,
		setInterval: noop,
		clearInterval: noop
	};
	vm.runInNewContext(read('js&css', 'web-accessible', 'www.youtube.com', 'player.js'), context);
	return context.ImprovedTube;
}

function setup (currentTime, segments) {
	const ImprovedTube = loadPlayer();
	const engine = ImprovedTube.smartSpeed;
	const video = {currentTime};
	engine._getVideo = () => video;
	engine.session = segments === undefined ? null : {sponsorSegments: segments};
	return {ImprovedTube, engine, video};
}

const SEGMENTS = [
	{category: 'intro', segment: [0, 12]},
	{category: 'sponsor', segment: [60, 90]},
	{category: 'outro', segment: [500, 520]}
];

describe('Skip sponsor or intro shortcut (#4570)', () => {
	test('jumps to the end of the sponsor segment that is playing', () => {
		const {engine, video} = setup(70, SEGMENTS);
		expect(engine.skipCurrentSegment()).toBe(true);
		expect(video.currentTime).toBe(90);
	});

	test('jumps to the end of the intro that is playing', () => {
		const {engine, video} = setup(3, SEGMENTS);
		expect(engine.skipCurrentSegment()).toBe(true);
		expect(video.currentTime).toBe(12);
	});

	test('does nothing outside a sponsor or intro segment', () => {
		const {engine, video} = setup(30, SEGMENTS);
		expect(engine.skipCurrentSegment()).toBe(false);
		expect(video.currentTime).toBe(30);
	});

	test('leaves outro segments alone', () => {
		const {engine, video} = setup(505, SEGMENTS);
		expect(engine.skipCurrentSegment()).toBe(false);
		expect(video.currentTime).toBe(505);
	});

	test('does nothing when no SponsorBlock data has loaded', () => {
		const {engine, video} = setup(70, undefined);
		expect(engine.skipCurrentSegment()).toBe(false);
		expect(video.currentTime).toBe(70);
	});

	test('the shortcut handler calls the skip and is listed in the menu', () => {
		const shortcuts = read('js&css', 'web-accessible', 'www.youtube.com', 'shortcuts.js');
		const handler = shortcuts.match(/ImprovedTube\.shortcutSkipSegment = function \(\) \{[\s\S]*?\n\};/);
		expect(handler).not.toBeNull();
		let calls = 0;
		const ImprovedTube = {smartSpeed: {skipCurrentSegment: () => { calls++; return true; }}};
		vm.runInNewContext(handler[0], {ImprovedTube});
		ImprovedTube.shortcutSkipSegment();
		expect(calls).toBe(1);
		expect(() => vm.runInNewContext(handler[0] + 'ImprovedTube.shortcutSkipSegment();', {ImprovedTube: {}})).not.toThrow();

		expect(read('menu', 'skeleton-parts', 'shortcuts.js')).toContain("shortcut_skip_segment: {\n\t\t\t\t\tcomponent: 'shortcut',\n\t\t\t\t\ttext: 'skipSponsorOrIntro'");
		expect(JSON.parse(read('_locales', 'en', 'messages.json')).skipSponsorOrIntro.message).toBe('Skip sponsor or intro');
	});
});

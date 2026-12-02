// Registry of every editable website text/link. The DEFAULTS here are the exact strings that were hard-coded in the pages,
// so with no overrides the website is unchanged. Admin edits are stored as overrides in Redis; "Reset" removes the override.
import { FEATURES, CAN_DO, NAV, CREATOR } from './content';
export const HOME_RULES = [['7 days free', 'Your trial starts when you first activate Jini on your computer.'], ['One computer per account', 'An account can be active on one computer at a time.'], ['One trial per computer', 'A new account or a reinstall does not start another trial.'], ['Then subscribe', 'When the 7 days end, Jini pauses until you subscribe.']];
export const HOME_STEPS = [['Listens', 'Say the wake word or hold push-to-talk.'], ['Thinks', 'Your request goes to Gemini with your own API key, plus tools like web search when needed.'], ['Speaks', 'Jini answers out loud. Your chat history stays on your computer.']];
export const STRIP = ['Voice conversation', 'Wake word', 'Push-to-talk', 'Local history', 'Web search', 'App control'];
export const WIJ_STEPS = [['Install Jini Desktop', 'Download the installer for your system from this website and install it.'], ['Activate with your account', 'Sign in on this website and link your device with the code shown in the app. Your 7-day free trial starts at your first activation.'], ['Talk or type', 'Use your voice (wake word or push-to-talk) or text.'], ['Jini processes your request', 'Your request is handled with Google Gemini, using your own API key.'], ['Jini answers or acts', 'You get a spoken or written reply, or Jini performs a supported action on your computer.'], ['Use the assistant features', 'Reminders, web search, file and app control, memory and more.']];
export const PLAN_RULES = ['Every computer gets one 7-day free trial, starting when you first activate Jini on it.', 'An account can be active on one computer at a time.', 'A new account or a reinstall does not start another trial on the same computer.', 'When the 7 days end, Jini pauses until you subscribe.'];
export const FOOTER_COLS = [
  ['Product', [['/', 'Home'], ['/#features', 'Features'], ['/#experience', 'Experience'], ['/what-is-jini#how', 'How it works'], ['/plans', 'Plans']]],
  ['Resources', [['/getting-started', 'Getting started'], ['/gemini-api-key', 'Gemini API key'], ['/tutorials', 'Tutorials'], ['/faq', 'FAQ']]],
  ['Legal', [['/terms', 'Terms and Conditions'], ['/privacy', 'Privacy Policy'], ['/refund-policy', 'Refund and Cancellation'], ['/pricing-policy', 'Subscription and Pricing']]],
  ['Company', [['/about', 'About Jini'], ['/contact', 'Contact Us'], ['/business-details', 'Business and support details']]],
];
export const DEFAULT_NAV = NAV;
// type: text | long | url
export const FIELDS = [];
const add = (group, k, label, def, type = 'text') => FIELDS.push({ group, k, label, def, type });
const H = 'Home page', P = 'Other pages', S = 'Header, footer and social links';
add(H, 'hero.badge', 'Hero: badge', 'Desktop AI agent · 7-day free trial');
add(H, 'hero.title', 'Hero: heading', 'Your AI. Your Voice. Your Digital Companion.');
add(H, 'hero.text', 'Hero: description', 'Meet Jini — an intelligent desktop AI agent designed to understand, communicate, and help you interact with your digital world.', 'long');
add(H, 'hero.btn1', 'Hero: button 1 text (empty hides it)', 'How Jini Works'); add(H, 'hero.btn1.url', 'Hero: button 1 link', '/what-is-jini#how', 'url');
add(H, 'hero.btn2', 'Hero: button 2 text (empty hides it)', 'What Can Jini Do?'); add(H, 'hero.btn2.url', 'Hero: button 2 link', '/what-is-jini#can-do', 'url');
add(H, 'hero.hint', 'Hero: hint under buttons', 'Move your mouse — Jini follows you.');
STRIP.forEach((x, i) => add(H, `strip.${i}`, `Highlight strip ${i + 1}`, x));
add(H, 'experience.title', 'Experience section: heading', 'Listening. Thinking. Speaking.'); add(H, 'experience.lead', 'Experience section: description', 'The three states you see every time you talk to Jini.', 'long');
add(H, 'features.title', 'Features section: heading', 'What Jini can do'); add(H, 'features.lead', 'Features section: description', 'Features of the Jini desktop app. Availability may vary by operating system.', 'long');
FEATURES.forEach(([t, d], i) => { add(H, `features.${i}.t`, `Feature ${i + 1}: title`, t); add(H, `features.${i}.d`, `Feature ${i + 1}: text`, d, 'long'); });
add(H, 'how.title', 'How it works section: heading', 'How it works'); add(H, 'how.lead', 'How it works section: description', 'From your voice to a spoken answer in three steps.', 'long');
HOME_STEPS.forEach(([t, d], i) => { add(H, `steps.${i}.t`, `Step ${i + 1}: title`, t); add(H, `steps.${i}.d`, `Step ${i + 1}: text`, d, 'long'); });
add(H, 'trial.title', 'Trial section: heading', 'Free for 7 days. Then subscribe.'); add(H, 'trial.lead', 'Trial section: description', 'Simple rules, so everyone gets a fair trial.', 'long');
HOME_RULES.forEach(([t, d], i) => { add(H, `rules.${i}.t`, `Trial rule ${i + 1}: title`, t); add(H, `rules.${i}.d`, `Trial rule ${i + 1}: text`, d, 'long'); });
add(H, 'trial.btn1', 'Trial section: button 1 text (empty hides it)', 'See subscription plans'); add(H, 'trial.btn1.url', 'Trial section: button 1 link', '/plans', 'url');
add(H, 'trial.btn2', 'Trial section: button 2 text (empty hides it)', 'How Jini works'); add(H, 'trial.btn2.url', 'Trial section: button 2 link', '/what-is-jini', 'url');
const W = 'What is Jini page';
add(W, 'wij.title', 'Page heading', 'What is Jini?'); add(W, 'wij.lead', 'Intro', 'Jini is a personal AI desktop agent. You talk to it naturally, by voice or text, and it helps with everyday computer tasks and productivity, powered by Google Gemini.', 'long');
add(W, 'wij.how.title', 'How it works: heading', 'How Jini works'); add(W, 'wij.how.lead', 'How it works: description', 'From install to answer, in six steps.', 'long');
WIJ_STEPS.forEach(([t, d], i) => { add(W, `wij.steps.${i}.t`, `Step ${i + 1}: title`, t); add(W, `wij.steps.${i}.d`, `Step ${i + 1}: text`, d, 'long'); });
add(W, 'wij.cando.title', 'Capabilities: heading', 'What can Jini do?'); add(W, 'wij.cando.lead', 'Capabilities: description', 'Capabilities of the current Jini Desktop app. Some features can vary by operating system.', 'long');
CAN_DO.forEach(([, t, d], i) => { add(W, `cando.${i}.t`, `Capability ${i + 1}: title`, t); add(W, `cando.${i}.d`, `Capability ${i + 1}: text`, d, 'long'); });
add(W, 'wij.free.title', 'Free trial: heading', 'Free trial'); add(W, 'wij.free.lead', 'Free trial: description', 'Every device gets one 7-day free trial. After the trial, choose a plan on the Plans page to keep using Jini.', 'long');
add(W, 'wij.free.btn', 'Free trial: button text (empty hides it)', 'View plans'); add(W, 'wij.free.btn.url', 'Free trial: button link', '/plans', 'url');
add(P, 'plans.title', 'Plans page: heading', 'Subscription plans'); add(P, 'plans.intro', 'Plans page: intro', 'Try Jini free for 7 days. Paid plans are coming soon.', 'long'); add(P, 'plans.rules.title', 'Plans page: rules heading', 'How the trial and plans work');
add(P, 'plans.soon.note', 'Plans page: note on Coming Soon plans', 'Pricing will be announced here before launch. Nothing can be purchased yet.', 'long');
PLAN_RULES.forEach((r, i) => add(P, `plans.rule.${i}`, `Plans page: rule ${i + 1}`, r, 'long'));
add(P, 'dlp.title', 'Downloads page: heading', 'Downloads'); add(P, 'dlp.intro', 'Downloads page: intro', 'Download Jini Desktop for your system. You need to be signed in, and your 7-day free trial starts when you first activate it.', 'long');
add(P, 'tut.title', 'Tutorials page: heading', 'Tutorials'); add(P, 'tut.intro', 'Tutorials page: intro', 'Video guides for using Jini.', 'long'); add(P, 'tut.empty', 'Tutorials page: text when there are no videos', 'No tutorials yet. Check back soon.');
add(S, 'brand.name', 'Brand name (header and footer)', 'JINI AI'); add(S, 'footer.tagline', 'Footer line after the copyright', 'A desktop AI agent.'); add(S, 'footer.get', 'Footer: download column heading', 'Get Jini');
['email', 'github', 'linkedin', 'instagram', 'youtube'].forEach((k) => add(S, `social.${k}`, `Social link: ${k}`, CREATOR[k], k === 'email' ? 'text' : 'url'));
export const DEF = Object.fromEntries(FIELDS.map((f) => [f.k, f.def]));
export const FIELD = Object.fromEntries(FIELDS.map((f) => [f.k, f]));
export const GROUPS = [...new Set(FIELDS.map((f) => f.group))];

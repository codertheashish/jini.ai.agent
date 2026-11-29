export const NAV = [['/', 'Home'], ['/#features', 'Features'], ['/#experience', 'Experience'], ['/what-is-jini#how', 'How it works'], ['/tutorials', 'Tutorials'], ['/plans', 'Plans'], ['/faq', 'FAQ']];
export const FEATURES = [
  ['Natural voice conversation', 'Talk to Jini and hear it answer back, the way you would with a person.'],
  ['Hindi, Hinglish and English', 'Switch between languages mid-sentence without changing settings.'],
  ['Gemini-powered intelligence', 'Understanding and replies come from Google Gemini, using your own API key.'],
  ['Voice input, speech output', 'Speak your request; Jini replies out loud.'],
  ['Wake word and push-to-talk', 'Call Jini hands-free, or hold a key when you want control.'],
  ['Personal memory', 'Jini saves important details you share, such as preferences and projects, and keeps them on your computer.'],
  ['Date-wise conversation history', 'Conversations are saved on your computer with the date and time, so you can find and retrieve them later.'],
  ['Computer and app control', 'Open and operate applications on your computer by voice.'],
  ['Web search', 'Look things up and bring back information.'],
  ['Files and productivity', 'Help with files and everyday tasks.'],
  ['Plugins and tools', 'Extend Jini with tool integrations.'],
  ['Avatar interface', 'An interactive agent avatar that shows when Jini is listening, thinking or speaking.'],
];
export const PAGES = {
  about: { title: 'About Jini', desc: 'What Jini AI is.', body: [
    ['A desktop AI agent', 'Jini is an AI agent that runs as an application on your computer. You talk to it, it understands you, and it helps you work with your files, apps and the web.'],
    ['Built for how people speak here', 'Jini is designed for Hindi, Hinglish and English, so you can speak naturally instead of translating in your head.'],
    ['Status', 'Jini is created and maintained by one developer. Features listed on this site may vary by operating system.']] },
  'how-it-works': { title: 'How Jini works', desc: 'From your voice to a spoken answer.', body: [
    ['1. Jini listens', 'Say the wake word or hold the push-to-talk key. Jini records what you say.'],
    ['2. Jini thinks', 'Your request is sent to Google Gemini using your own API key. Jini can also use tools, such as web search or app control, to complete it.'],
    ['3. Jini answers', 'The reply is spoken aloud and shown in the interface. Jini keeps the current session in mind for follow-up questions, and saves only important personal details to its local memory.']] },
  'getting-started': { title: 'Getting started', desc: 'Set up Jini on your computer.', body: [
    ['Before you start', 'Create a free account on this website. Your 7-day free trial starts when you first activate Jini on your computer.'],
    ['Install and activate', 'Download the installer, open Jini Desktop and note the 8-character activation code it shows. Sign in here, open the Activate page and enter the code.'],
    ['Need a key?', 'Follow the Gemini API key guide. It takes a few minutes.']] },
  'gemini-api-key': { title: 'Gemini API key setup', desc: 'Get your own Google Gemini API key.', body: [
    ['Why you need one', 'Jini uses your personal Gemini API key, so your usage is under your own Google account.'],
    ['Create the key', 'Open Google AI Studio (aistudio.google.com), sign in with your Google account, choose \u201cGet API key\u201d, and create a key.'],
    ['Keep it private', 'Do not share your key or post it publicly. Paste it only into Jini\u2019s settings on your computer. Google\u2019s current limits and pricing apply; check them in AI Studio.']] },
  privacy: { title: 'Privacy and security', desc: 'How Jini handles your data.', body: [
    ['Stored on your computer', 'Your conversations are saved locally on your computer with the date and time, so you can retrieve them later. Personal memory, the important details Jini saves for later, is also stored locally. No cloud conversation sync is implemented.'],
    ['Your own Gemini key', 'You provide your own Gemini API key. Live voice and text processing may be sent to Google\u2019s Gemini services, under Google\u2019s own terms.'],
    ['This website', 'This website does not collect your desktop conversations and does not use analytics or tracking.'],
    ['Limits of this page', 'Jini is software made by an individual developer. We describe what it does today and do not promise protection beyond that.']] },
  faq: { title: 'FAQ', desc: 'Common questions.', body: [
    ['Is Jini available to download?', 'Yes. Sign in, then use the Download button for your system. Your 7-day free trial starts when you activate it.'],
    ['Does Jini work on Windows and macOS?', 'Both are planned. Some features may not work on every operating system.'],
    ['Is it free?', 'Every computer gets one 7-day free trial. After that you need a subscription. You also need your own Gemini API key, and Google\u2019s terms apply to its usage.'],
    ['Where is my data?', 'Personal memory and your conversation history (saved with date and time) stay on your computer. See Privacy.'],
    ['Which languages work?', 'Hindi, Hinglish and English.']] },
  contact: { title: 'Contact and creator', desc: 'Who makes Jini.', body: [
    ['Creator', 'codertheashish'],
    ['Email', 'jini.ai.agent@gmail.com'],
    ['GitHub', 'https://github.com/codertheashish']] },
};
export const CREATOR = { name: 'codertheashish', email: 'jini.ai.agent@gmail.com', github: 'https://github.com/codertheashish', linkedin: 'https://www.linkedin.com/in/codertheashish/', instagram: 'https://www.instagram.com/jini.ai.agent/', youtube: 'https://www.youtube.com/@jini-ai-agent' };
PAGES.contact.body = [['Creator', CREATOR.name], ['Email', CREATOR.email], ['GitHub', CREATOR.github], ['LinkedIn', CREATOR.linkedin], ['Instagram', CREATOR.instagram], ['YouTube', CREATOR.youtube]];
PAGES.privacy.body.push(['Website accounts', 'Accounts on this website are optional and are not needed to use Jini. If you create one, your name and email are stored with the site\u2019s database provider, and passwords are stored only as salted hashes. Signing in with Google shares your name and email address with this website.']);
PAGES.privacy.body.push(['Device activation and trial', 'When you activate Jini, our server stores your account email, a hashed device identifier (not your hardware details) and your trial dates. This is used only to give one free trial per device and to allow one active installation per account.']);
export const CAN_DO = [
  ['mic', 'Voice conversation', 'Talk to Jini in real time using the Gemini Live API and hear it answer.'],
  ['bolt', 'Wake word and push-to-talk', 'Say \u201cHey Jini\u201d (detected locally) or hold Ctrl+Space to talk.'],
  ['globe', 'Hindi, Hinglish and English', 'Speak the way you naturally do.'],
  ['monitor', 'Computer control', 'Open apps, manage files, control the browser and change system settings.'],
  ['search', 'Web search and information', 'Search the web and get answers like the weather, by voice.'],
  ['spark', 'Screen understanding', 'Jini can look at your screen to help with what you are doing.'],
  ['cal', 'Reminders', 'Scheduled reminders as native notifications on your system.'],
  ['folder', 'Conversation history', 'Conversations are saved locally with the date and time, so you can retrieve them later.'],
  ['brain', 'Personal memory', 'Remembers details you share, stored locally on your computer.'],
  ['plug', 'Plugins', 'Extend Jini with additional tools.'],
  ['wave', 'Video playback', 'Play videos, including YouTube links.'],
];
PAGES.faq.body.push(['How does the free trial work?', 'Every computer gets one 7-day free trial, starting when you first activate Jini on it with your account. Creating another account or reinstalling does not start a new trial.'], ['Can I use Jini on more than one computer?', 'An account can be active on one computer at a time. If you change computers, contact us and we will help you move your activation.'], ['What happens after the 7 days?', 'Jini pauses until you subscribe. Monthly, Yearly and Lifetime plans are coming soon; see the Plans page.']);

const UPD = 'Last updated 26 November 2026.';
Object.assign(PAGES, {
  terms: { title: 'Terms and Conditions', desc: UPD + ' The rules for using JINI AI and this website.', body: [
    ['Who we are', `JINI AI is a desktop AI agent, together with this website, created and operated by ${CREATOR.name}. In these terms, we, us and our mean the creator of JINI AI. You can reach us at ${CREATOR.email}.`],
    ['Agreeing to these terms', 'By creating an account, downloading or using JINI, you agree to these terms and to our Privacy Policy. If you do not agree, please do not use JINI. You must be old enough to enter a binding agreement where you live, or use JINI with the permission of a parent or guardian.'],
    ['Your account', 'Give accurate information and keep your sign-in details private. You are responsible for activity on your account. An account can be active on one computer at a time.'],
    ['Free trial', 'Each computer gets one 7-day free trial. It starts when you first activate JINI on that computer. Creating another account, signing out or reinstalling does not start another trial on the same computer. We calculate trial time on our servers. When the trial ends, JINI pauses until you subscribe.'],
    ['Paid plans', 'Monthly, Yearly and Lifetime plans are coming soon and are not on sale yet. When they launch, the Subscription and Pricing Policy and the Refund and Cancellation Policy will apply.'],
    ['Your Gemini API key', 'JINI uses your own Google Gemini API key. You are responsible for keeping it private, for any usage costs, and for following Google\u2019s terms. Your requests may be processed by Google.'],
    ['AI responses and actions', 'AI responses can be wrong or incomplete. Check anything important before relying on it. JINI can control applications and files on your computer when you ask it to, and you are responsible for the actions you request.'],
    ['Acceptable use', 'Do not use JINI or this website to break the law or harm others. Do not try to bypass, tamper with or share the trial, activation or device limits, and do not overload or attack our services.'],
    ['Availability and changes', 'JINI and this website are provided as they are. Features may differ between operating systems and may change or be removed. We do not promise uninterrupted or error-free service.'],
    ['Limits on our liability', 'To the extent the law allows, we are not liable for indirect or consequential losses, or for loss of data, arising from your use of JINI. Nothing in these terms limits any liability that cannot be limited by law.'],
    ['Suspension and ending', 'You can stop using JINI at any time. We may suspend or end access if these terms are broken or the service is abused.'],
    ['Changes to these terms', 'We may update these terms. The date at the top shows when they last changed. Continuing to use JINI after a change means you accept the updated terms.'],
    ['Governing law', 'These terms are governed by the laws of India.'],
    ['Contact', CREATOR.email]] },
  privacy: { title: 'Privacy Policy', desc: UPD + ' What JINI AI and this website collect, and why.', body: [
    ['Summary', 'Your conversations and personal memory stay on your computer. This website only holds the account and trial details described below. We use no analytics, advertising or tracking.'],
    ['Stored on your computer', 'Jini Desktop saves your conversations locally with the date and time, so you can retrieve them later. Personal memory, the details Jini saves for later, is also stored locally. No cloud conversation sync is implemented, and this website does not receive your desktop conversations.'],
    ['Google Gemini', 'You provide your own Gemini API key. Voice and text you send to Jini may be processed by Google\u2019s Gemini services, under Google\u2019s own terms and privacy policy.'],
    ['Account details we collect', 'When you create an account we store your name and email address. If you sign in with Google, Google shares your name and email address with us. Passwords for email accounts are stored only as salted hashes, never in plain text.'],
    ['Trial and activation details', 'To run the free trial and the one-computer rule we store a one-way hashed identifier of your computer, the time you activated JINI, and which account it is linked to. We do not collect the name of your computer, files, or other personal hardware details.'],
    ['Cookies', 'We use only essential cookies, to keep you signed in and to protect sign-in. We do not use advertising or analytics cookies.'],
    ['Abuse prevention', 'We keep a security log of sign-in attempts (time, method, success or failure, and IP address) to protect accounts and prevent abuse. The log is visible to the site administrator and may be copied to the administrator\u2019s Google Sheet. We do not use it to build a profile of you.'],
    ['Service providers', 'We use Vercel to host this website, Upstash to store account and trial records, Google for sign-in, Gemini and Google Sheets (administrator records), and GitHub to store website content such as screenshots. They process data only to provide those services.'],
    ['How long we keep data', 'We keep account and trial records while your account exists. We may keep the one-way hashed computer identifier after an account is deleted, so that the one free trial per computer cannot be reset.'],
    ['Your choices', `You can ask us to access, correct or delete your account details by writing to ${CREATOR.email}.`],
    ['Children', 'JINI is not directed at children under 13, and we do not knowingly collect their information.'],
    ['Changes', 'We will update this policy here and change the date above when it changes.'],
    ['Contact', CREATOR.email]] },
  'refund-policy': { title: 'Refund and Cancellation Policy', desc: UPD + ' How cancellations and refunds will work.', body: [
    ['Current status', 'No paid plan is on sale yet and this website does not collect any payment. So there is currently nothing to cancel or refund.'],
    ['Free trial', 'The 7-day free trial costs nothing. We do not ask for card or payment details, and you are never charged automatically when the trial ends.'],
    ['When paid plans launch', 'Monthly, Yearly and Lifetime plans are coming soon. Before any payment is taken, this page will be updated with the cancellation steps and refund conditions for each plan, and they will be shown to you before you buy.'],
    ['Stopping use and deleting your account', `You can stop using JINI at any time. To delete your account, write to ${CREATOR.email}.`],
    ['Questions', CREATOR.email]] },
  'pricing-policy': { title: 'Subscription and Pricing Policy', desc: UPD + ' Plans, pricing and the free trial.', body: [
    ['Plans', 'Three plans are planned: Monthly, Yearly and Lifetime Access. All three are coming soon and none is on sale yet.'],
    ['Prices', 'No prices are set yet. Prices will be shown clearly on the Plans page before you buy, together with the currency and any taxes that apply.'],
    ['Free trial', 'Each computer gets one 7-day free trial, starting when you first activate JINI on it. A new account or a reinstall does not start another trial on the same computer.'],
    ['One computer per account', `An account can be active on one computer at a time. If you change computers, write to ${CREATOR.email} and we will help you move your activation.`],
    ['After the trial', 'When the 7 days end, JINI pauses until you subscribe to a plan.'],
    ['Payments', 'This website does not take payments today. When plans launch, payments will be handled by a third-party payment provider and we will state this here.'],
    ['Changes', 'We may change plans or prices. Any change will be published on the Plans page before it applies.'],
    ['Contact', CREATOR.email]] },
});
PAGES.contact = { title: 'Contact Us', desc: 'How to reach the JINI AI team.', body: [
  ['Support email', CREATOR.email],
  ['What to write about', 'The app, your account, the free trial or activation, moving to a new computer, or plans. Please include the email of your JINI account.'],
  ['Creator', CREATOR.name], ['GitHub', CREATOR.github], ['LinkedIn', CREATOR.linkedin], ['Instagram', CREATOR.instagram], ['YouTube', CREATOR.youtube]] };

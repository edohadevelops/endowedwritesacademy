// Step-by-step tours for each admin page. Each step points at an element
// marked with data-tour="…". Steps whose element isn't on screen (empty
// lists, hidden on phones) are skipped automatically.

export interface TourStep {
  target: string;
  title: string;
  body: string;
}

export type TourId =
  | 'dashboard' | 'posts' | 'editor' | 'comments' | 'media' | 'categories' | 'settings' | 'import' | 'preview'
  | 'learn-home' | 'learn-course' | 'learn-lesson' | 'learn-assignments' | 'learn-community' | 'learn-messages' | 'learn-writing' | 'learn-workbook'
  | 'desk-overview' | 'desk-cohorts' | 'desk-curriculum' | 'desk-lesson' | 'desk-students' | 'desk-review' | 'desk-review-work' | 'desk-workbook' | 'desk-site';

export const TOURS: Record<TourId, { title: string; steps: TourStep[] }> = {
  dashboard: {
    title: 'Welcome to your writing desk',
    steps: [
      { target: 'admin-nav', title: 'Everything lives in this menu', body: 'Write articles, answer comments, manage images and change how the blog looks. Each page has its own short tour the first time you open it.' },
      { target: 'new-article', title: 'Start writing', body: 'Opens a fresh article. It saves itself as you type, so you can stop and come back any time.' },
      { target: 'stats', title: 'Your blog at a glance', body: 'Published, drafts, scheduled and comments waiting for you. Click any number to jump straight to that list.' },
      { target: 'recent', title: 'Pick up where you left off', body: 'The articles you edited most recently. Click one to keep working on it.' },
      { target: 'activity', title: 'What changed', body: 'A log of publishing and editing, so you always know what happened and when.' },
      { target: 'view-blog', title: 'See it as readers do', body: 'Opens the public blog in a new tab.' },
      { target: 'page-help', title: 'Need this again?', body: 'Press the question mark on any page to replay its tour. You can turn the hover tips off in Settings → Account.' },
    ],
  },
  posts: {
    title: 'Managing articles',
    steps: [
      { target: 'status-tabs', title: 'Filter by status', body: 'Drafts are private. Scheduled articles go live on their own at the time you set. Trash keeps deleted articles so you can restore them.' },
      { target: 'post-search', title: 'Find an article', body: 'Search by title, web address or summary. Use the menus beside it to filter by category or change the order.' },
      { target: 'select-all', title: 'Work on many at once', body: 'Tick articles to publish, unpublish, archive or trash them together.' },
      { target: 'row-actions', title: 'More actions', body: 'Each article has a menu: edit, preview, feature it on the blog home, duplicate it, or move it to the trash.' },
      { target: 'bulk-import', title: 'Bring in older articles', body: 'Upload many articles at once from Word, Markdown, a spreadsheet or a Blogger backup.' },
    ],
  },
  editor: {
    title: 'Writing an article',
    steps: [
      { target: 'title', title: 'Give it a title', body: 'The web address fills in from the title automatically. Press Enter to jump into the article text.' },
      { target: 'toolbar', title: 'Format as you write', body: 'Headings, bold, lists, quotes and links. Hover over any button to see what it does. Ctrl+B, Ctrl+I and Ctrl+K work too.' },
      { target: 'block-type', title: 'Headings build the contents list', body: 'Use Heading and Subheading for sections. Long articles get a clickable “In this article” list from them.' },
      { target: 'insert-image', title: 'Add images', body: 'Pick from your library or upload a new one. Always describe the image in the alt text for readers who can’t see it.' },
      { target: 'insert-math', title: 'Equations', body: 'Write LaTeX like \\frac{a}{b} and it appears as a properly typeset equation.' },
      { target: 'insert-cta', title: 'Invite readers in', body: 'Adds a call-to-action box, for example pointing readers to the academy. Edit its text right below the toolbar once it’s selected.' },
      { target: 'move-block', title: 'Reorder', body: 'Move the paragraph, image or table your cursor is in up or down.' },
      { target: 'save-state', title: 'Saving is automatic', body: 'Drafts save a moment after you stop typing. If something fails, your work stays safe in this browser and saving retries.' },
      { target: 'preview', title: 'Preview privately', body: 'See exactly what readers will see. Only you can open the preview.' },
      { target: 'settings-toggle', title: 'Article settings', body: 'On a phone, the publishing options, image, category and summary live behind this button.' },
      { target: 'publish-panel', title: 'Publish or schedule', body: 'Publish now, or pick a date and time to go live later. Once live, edits wait until you press Update.' },
      { target: 'slug', title: 'Web address', body: 'Keep it short and readable. If you change it after publishing, the old link keeps working.' },
      { target: 'featured-image', title: 'Featured image', body: 'Shown on the blog home and in link previews on WhatsApp, X and Facebook.' },
      { target: 'organise', title: 'Category and tags', body: 'Categories are the main topics readers browse. Tags are smaller labels that help link related articles.' },
      { target: 'excerpt', title: 'Summary', body: 'One or two sentences shown under the title and on article cards.' },
      { target: 'seo', title: 'Search and sharing', body: 'Optional. Change how the article appears in Google results and shared links.' },
      { target: 'revisions', title: 'Go back in time', body: 'Earlier versions are kept automatically. Preview any of them and restore it in one click.' },
    ],
  },
  comments: {
    title: 'Looking after comments',
    steps: [
      { target: 'comment-tabs', title: 'Nothing appears without you', body: 'New comments wait here until you approve them. Spam and rejected comments stay hidden from readers.' },
      { target: 'comment-filter', title: 'One article at a time', body: 'Narrow the list to a single article.' },
      { target: 'comment-card', title: 'Approve, reject or mark as spam', body: 'Approved comments show under the article straight away. Delete removes a comment for good.' },
      { target: 'comment-flags', title: 'Automatic checks', body: 'Suspicious comments are flagged with the reason, like too many links or a blocked word. You still decide.' },
    ],
  },
  media: {
    title: 'Your image library',
    steps: [
      { target: 'media-upload', title: 'Upload images', body: 'JPG, PNG, WebP, AVIF or GIF up to 8 MB. Images are resized and cleaned of hidden location data automatically. You can also drag files onto the page.' },
      { target: 'media-search', title: 'Find an image', body: 'Search by file name or description.' },
      { target: 'media-grid', title: 'Edit details', body: 'Click an image to add alt text, see where it’s used, swap the file everywhere at once, or delete it if it’s unused.' },
    ],
  },
  categories: {
    title: 'Organising topics',
    steps: [
      { target: 'cat-list', title: 'Categories', body: 'The main topics on the blog. Readers can filter by them, and each one gets its own page.' },
      { target: 'cat-reorder', title: 'Set the order', body: 'Use the arrows to choose the order topics appear in on the blog.' },
      { target: 'cat-form', title: 'Add or rename', body: 'Give each category a short name and an optional description that appears on its page.' },
      { target: 'tag-list', title: 'Tags', body: 'Tags are created while you write. Remove ones you no longer need here.' },
    ],
  },
  settings: {
    title: 'Making the blog yours',
    steps: [
      { target: 'settings-tabs', title: 'Everything is grouped', body: 'Brand, blog home text, menus and footer, comment rules, search settings and your account.' },
      { target: 'settings-brand', title: 'Brand', body: 'Change the name, logo, accent colour and text style. The colour checker makes sure buttons stay readable.' },
      { target: 'settings-save', title: 'Save when ready', body: 'Nothing changes on the live blog until you save. Discard undoes everything since your last save.' },
    ],
  },
  import: {
    title: 'Bringing in many articles',
    steps: [
      { target: 'import-drop', title: 'Drop your files here', body: 'Word documents, Markdown, HTML, a spreadsheet (CSV), a Blogger backup or an import bundle. Add any images the articles use too.' },
      { target: 'import-template', title: 'Using a spreadsheet?', body: 'Download the template to see which columns are understood.' },
      { target: 'import-defaults', title: 'Choose the defaults', body: 'Decide whether imported articles start as drafts or published, and which category they go into if the file doesn’t say.' },
    ],
  },
  preview: {
    title: 'Preview',
    steps: [
      { target: 'preview-banner', title: 'Only you can see this', body: 'This is exactly how the article will look to readers. Go back to editing when you’re ready.' },
    ],
  },

  // ---------------------------------------------------------------- academy: students
  'learn-home': {
    title: 'Welcome to your learning home',
    steps: [
      { target: 'learn-nav', title: 'Everything is in this menu', body: 'Your course, assignments, the class community and messages to Esther. On a phone, the menu sits at the bottom of the screen.' },
      { target: 'continue', title: 'Pick up where you stopped', body: 'This card always takes you to the next lesson, at the exact moment you left off.' },
      { target: 'this-week', title: 'This week', body: 'A new week opens every seven days, in the morning Lagos time. Lessons for later weeks stay locked until then.' },
      { target: 'due', title: 'Work due soon', body: 'Assignments with their deadlines. Tap one to hand in your work.' },
      { target: 'progress', title: 'Your progress', body: 'How much of the course you’ve finished. Finish every lesson and assignment to earn your certificate.' },
      { target: 'learn-bell', title: 'Notifications', body: 'Feedback, announcements and replies to your questions appear here.' },
    ],
  },
  'learn-course': {
    title: 'Your course',
    steps: [
      { target: 'weeks', title: 'Twelve weeks', body: 'Open a week to see its lessons. A lock means the week hasn’t opened yet; the date it opens is shown beside it.' },
    ],
  },
  'learn-lesson': {
    title: 'Watching a lesson',
    steps: [
      { target: 'studio-player', title: 'Watch or listen', body: 'Your place is saved as you go, so you can stop any time and continue later, even on another device.' },
      { target: 'studio-tools', title: 'Save data', body: 'Switch to Audio to use far less data. Change the speed, or bookmark a moment to come back to.' },
      { target: 'studio-tabs', title: 'Notes and materials', body: 'Lesson notes, the case scenario, links, the transcript, your private notes and questions from classmates.' },
      { target: 'studio-focus', title: 'Focus mode', body: 'Hides everything else and starts a study timer.' },
      { target: 'studio-complete', title: 'Mark it complete', body: 'Lessons also complete on their own when you reach the end.' },
    ],
  },
  'learn-assignments': {
    title: 'Assignments',
    steps: [
      { target: 'assign-filter', title: 'What’s left to do', body: '“To do” shows work you haven’t handed in, including anything Esther asked you to revise.' },
      { target: 'assign-list', title: 'Open one to hand it in', body: 'Share a Google Docs link, upload a file, or type your answer. You get a receipt straight away.' },
    ],
  },
  'learn-community': {
    title: 'The class community',
    steps: [
      { target: 'ask', title: 'Ask anything', body: 'Questions about a lesson, an idea you want feedback on, or something that might help others.' },
      { target: 'threads', title: 'Read and reply', body: 'Answers from Esther and the team are highlighted so they’re easy to spot.' },
    ],
  },
  'learn-messages': {
    title: 'Messages',
    steps: [
      { target: 'channels', title: 'Class chat or Esther', body: 'The class chat is for everyone in your cohort. “Message Esther” is private between you and the teaching team.' },
      { target: 'chat', title: 'Write a message', body: 'Press Enter to send. Use Shift and Enter for a new line.' },
    ],
  },
  'learn-writing': {
    title: 'The Writing Lab',
    steps: [
      { target: 'prompt', title: 'A prompt every week', body: 'Pick one and start writing. Your drafts save as you type and stay private.' },
    ],
  },
  'learn-workbook': {
    title: 'The workbook',
    steps: [
      { target: 'toc', title: 'Chapters', body: 'Jump to any chapter. The workbook remembers where you stopped reading.' },
    ],
  },
  // ---------------------------------------------------------------- academy: teaching desk
  'desk-overview': {
    title: 'Welcome to your teaching desk',
    steps: [
      { target: 'cohort-switch', title: 'Choose the class', body: 'Everything on the desk belongs to one cohort. Switch here to work on another.' },
      { target: 'desk-counters', title: 'What needs you today', body: 'Work to review, unanswered questions, unread messages and students who may need a check-in. Click a number to go straight there.' },
      { target: 'nav-curriculum', title: 'Build the course', body: 'Weeks, lessons, recordings, notes and links. Lessons open to students automatically each week.' },
      { target: 'nav-review', title: 'Give feedback', body: 'Read what students handed in and reply. They get a notification straight away.' },
      { target: 'nav-students', title: 'Your students', body: 'Progress for each person, and a button to add someone who paid you directly.' },
      { target: 'nav-answers', title: 'Your answer library', body: 'When a student messages you, the desk suggests answers you’ve given to similar questions. Only you see them, and nothing is sent unless you send it.' },
      { target: 'nav-stories', title: 'Student stories', body: 'Students write about what they’re learning. Nothing is published until you approve it, and you can feature the best ones on the website when the student agrees.' },
      { target: 'nav-report', title: 'Cohort report', body: 'What students struggled with, where they dropped off and how fast questions were answered. Print it or copy it to share.' },
      { target: 'nav-site', title: 'Your website', body: 'Change the words, photos and questions on the public pages yourself.' },
    ],
  },
  'desk-cohorts': {
    title: 'Cohorts',
    steps: [
      { target: 'new-cohort', title: 'Start a new class', body: 'Set the dates and price, then copy the lessons from a previous cohort so you don’t start from scratch.' },
    ],
  },
  'desk-curriculum': {
    title: 'Building the curriculum',
    steps: [
      { target: 'weeks', title: 'Weeks and lessons', body: 'Open a week to add or reorder lessons. The eye icon shows a lesson the way students see it. New lessons start as drafts.' },
    ],
  },
  'desk-lesson': {
    title: 'Editing a lesson',
    steps: [
      { target: 'lesson-media', title: 'Add the recording', body: 'Upload the video, and an audio version for students saving data.' },
      { target: 'publish', title: 'Publish when ready', body: 'Students see a published lesson as soon as its week opens. Until then it stays out of sight.' },
    ],
  },
  'desk-students': {
    title: 'Students',
    steps: [
      { target: 'add-student', title: 'Add someone who paid you directly', body: 'For bank transfers and cash. Write how they paid so the record is clear.' },
    ],
  },
  'desk-review': {
    title: 'Assignments',
    steps: [
      { target: 'nav-review', title: 'Work to review', body: 'Open an assignment to see who handed it in and leave feedback, one student after another.' },
    ],
  },
  'desk-review-work': {
    title: 'Reviewing work',
    steps: [
      { target: 'feedback-box', title: 'Write feedback', body: '“Mark complete” sends it and moves to the next student. “Ask for a revision” lets them hand in a new version. The staff note is never shown to students.' },
    ],
  },
  'desk-workbook': {
    title: 'The workbook',
    steps: [
      { target: 'nav-curriculum', title: 'Chapters', body: 'Paste each chapter in. Students read it inside the academy and can’t download it unless you allow copying.' },
    ],
  },
  'desk-site': {
    title: 'Your public pages',
    steps: [
      { target: 'nav-site', title: 'Edit, then publish', body: 'Change any text or photo, then press Publish changes at the bottom. Visitors see it straight away.' },
    ],
  },
};

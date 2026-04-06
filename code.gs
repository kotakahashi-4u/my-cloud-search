/**
 * Webアプリとしてアクセスされた時にHTMLを返す関数
 */
function doGet() {
  return HtmlService.createTemplateFromFile('index')
      .evaluate()
      .setTitle('My Cloud Search')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1.0') // モバイル対応: ビューポートの明示
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

const MAX_RESULTS = 50;

/**
 * 1. Google Drive の検索関数
 */
function searchDrive(keyword) {
  if (!keyword) return [];
  const results = [];
  try {
    const files = DriveApp.searchFiles(`fullText contains "${keyword}"`);
    let count = 0;
    while (files.hasNext() && count < MAX_RESULTS) { 
      const file = files.next();
      const mime = file.getMimeType();
      
      const d = file.getLastUpdated();
      const metaDate = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
      
      results.push({
        type: 'drive',
        icon: getDriveIcon(mime),
        iconColor: getDriveIconColor(mime),
        title: file.getName(),
        subtitle: `${getDriveSubtitle(mime)} • Google ドライブ`,
        snippet: '',
        date: d.getTime(),
        meta: `最終更新: ${metaDate}`,
        url: file.getUrl()
      });
      count++;
    }
  } catch(e) {
    console.error("Drive Search Error:", e);
  }
  return results;
}

/**
 * 2. Gmail の検索関数 (APIハイブリッド版)
 */
function searchGmail(keyword) {
  if (!keyword) return [];
  const results = [];
  try {
    const threads = GmailApp.search(keyword, 0, MAX_RESULTS); 

    if (threads.length > 0) {
      const listResponse = Gmail.Users.Threads.list('me', {
        q: keyword,
        maxResults: MAX_RESULTS
      });
      
      const snippetMap = {};
      if (listResponse.threads) {
        listResponse.threads.forEach(t => {
          snippetMap[t.id] = t.snippet ? t.snippet.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&') : '';
        });
      }

      const messages2D = GmailApp.getMessagesForThreads(threads);

      for (let i = 0; i < threads.length; i++) {
        const t = threads[i];
        const id = t.getId();
        const messages = messages2D[i];
        
        if (!messages || messages.length === 0) continue;
        
        const firstMsg = messages[0];
        const lastMsg = messages[messages.length - 1]; 
        
        const subject = firstMsg.getSubject() || '(件名なし)';
        const dateObj = lastMsg.getDate();
        
        const metaDate = `${dateObj.getFullYear()}年${dateObj.getMonth() + 1}月${dateObj.getDate()}日`;
        const snippet = snippetMap[id] || '';

        results.push({
          type: 'mail',
          icon: 'mail',
          iconColor: '#EA4335',
          title: subject,
          subtitle: 'メール • Gmail',
          snippet: snippet ? `${snippet}...` : '', 
          date: dateObj.getTime(),
          meta: `受信日: ${metaDate}`,
          url: `https://mail.google.com/mail/u/0/#search/${encodeURIComponent(keyword)}/${id}`
        });
      }
    }
  } catch(e) {
    console.error("Gmail Search Error:", e);
  }
  return results;
}

/**
 * 3. Google Calendar の検索関数
 */
function searchCalendar(keyword) {
  if (!keyword) return [];
  const results = [];
  try {
    const now = new Date();
    const past = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000); 
    const future = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000); 
    
    const events = CalendarApp.getEvents(past, future, {search: keyword});
    let calCount = 0;
    const userEmail = Session.getActiveUser().getEmail();

    for (let j = 0; j < events.length && calCount < MAX_RESULTS; j++) {
      const event = events[j];
      const startTime = event.getStartTime();
      const desc = event.getDescription() || '';
      
      const calSnippet = desc.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().substring(0, 100);
      
      const eventIdBase = event.getId().split('@')[0];
      const eidString = `${eventIdBase} ${userEmail}`;
      const eid = Utilities.base64Encode(eidString).replace(/=/g, '');
      const eventUrl = `https://calendar.google.com/calendar/event?eid=${eid}`;

      const hh = String(startTime.getHours()).padStart(2, '0');
      const mm = String(startTime.getMinutes()).padStart(2, '0');
      const metaDate = `${startTime.getFullYear()}年${startTime.getMonth() + 1}月${startTime.getDate()}日 ${hh}:${mm}`;

      results.push({
        type: 'calendar',
        icon: 'event',
        iconColor: '#4285F4',
        title: event.getTitle() || '(タイトルなし)',
        subtitle: '予定 • カレンダー',
        snippet: calSnippet ? `${calSnippet}...` : '',
        date: startTime.getTime(), 
        meta: `日時: ${metaDate}`,
        url: eventUrl
      });
      calCount++;
    }
  } catch(e) {
    console.error("Calendar Search Error:", e);
  }
  return results;
}

// --- 以下の補助関数はそのまま ---
const getDriveIcon = (mime) => {
  if (mime === MimeType.FOLDER) return 'folder';
  if (mime === MimeType.GOOGLE_DOCS) return 'description';
  if (mime === MimeType.GOOGLE_SHEETS) return 'table_chart';
  if (mime === MimeType.GOOGLE_SLIDES) return 'slideshow';
  if (mime === MimeType.GOOGLE_SITES) return 'web';
  return 'insert_drive_file';
};

const getDriveIconColor = (mime) => {
  if (mime === MimeType.FOLDER) return '#5f6368'; 
  if (mime === MimeType.GOOGLE_DOCS) return '#4285f4'; 
  if (mime === MimeType.GOOGLE_SHEETS) return '#0f9d58'; 
  if (mime === MimeType.GOOGLE_SLIDES) return '#f4b400'; 
  if (mime === MimeType.GOOGLE_SITES) return '#3f51b5'; 
  return '#5f6368';
};

const getDriveSubtitle = (mime) => {
  if (mime === MimeType.FOLDER) return 'フォルダ';
  if (mime === MimeType.GOOGLE_DOCS) return 'ドキュメント';
  if (mime === MimeType.GOOGLE_SHEETS) return 'スプレッドシート';
  if (mime === MimeType.GOOGLE_SLIDES) return 'プレゼンテーション';
  if (mime === MimeType.GOOGLE_SITES) return 'サイト';
  return 'ファイル';
};

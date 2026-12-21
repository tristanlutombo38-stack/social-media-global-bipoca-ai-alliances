/**
 * Global Bipoca AI Alliances — backend Google Apps Script (fichier unique).
 * Propriétés du script : ADMIN_EMAIL (obligatoire), MEDIA_FOLDER_ID (facultatif),
 * BLOCKED_WORDS (facultatif, mots ou expressions interdits séparés par des virgules).
 * Laisser ALLOWED_DOMAIN vide pour accepter tous les e-mails invités.
 * Déploiement : Exécuter en tant que « Moi », accès « Tout le monde ».
 */
const DEFAULT_SPREADSHEET_ID = '1bdZp06uo-kYGi-jhnW-8gV5AnqSmr-t9Vo79xz2wSJU';
const APP_SCHEMA = {
  Users: ['user_id','google_email','display_name','status','joined_at','consent_at','blocked_at','whatsapp_phone','whatsapp_opt_in_at','avatar_data','plan','first_name','last_name','birth_date','gender','country','region','city','bio','discoverable','password_hash','login_fails','locked_until','skills','interests','mentoring','avatar_file_id'],
  Groups: ['group_id','name','description','parent_group_id','created_by','created_at','status','rules','post_mode','allow_files','slow_mode'],
  Memberships: ['membership_id','user_id','group_id','role','joined_at','status','muted'],
  Posts: ['post_id','group_id','author_user_id','body','created_at','edited_at','status','conversation_id','parent_post_id','pinned'],
  Attachments: ['attachment_id','post_id','drive_file_id','mime_type','file_name','size_bytes','uploaded_by','created_at','status'],
  invitation: ['invitation_id','group_id','created_by','token_hash','expires_at','max_uses','use_count','created_at','status'],
  AuditLog: ['event_id','actor_user_id','action','target_type','target_id','created_at','details_json'],
  Conversations: ['conversation_id','participant_ids_json','created_at','updated_at','status','read_json'],
  Reactions: ['reaction_id','post_id','user_id','emoji','created_at'],
  Reports: ['report_id','post_id','reported_by','reason','created_at','status','reviewed_by','reviewed_at'],
  BlockedContacts: ['contact_id','phone_e164','reason','status','created_at','created_by'],
  AuthSessions: ['session_id','session_key_hash','google_email','verified_at','expires_at','status','method','device'],
  AuthChallenges: ['challenge_id','session_key_hash','google_email','code_hash','created_at','expires_at','attempts','status'],
  AdminMessages: ['message_id','user_id','subject','body','created_at','status','reply','replied_at'],
  Meetings: ['meeting_id','group_id','title','room','starts_at','created_by','created_at','status'],
  Announcements: ['announcement_id','title','body','created_by','created_at','status','public'],
  Calls: ['call_id','caller_id','callee_id','type','room','created_at','status'],
  Notifications: ['notif_id','user_id','type','title','body','created_at','read_at'],
  MemberBlocks: ['block_id','user_id','blocked_id','created_at','status'],
  Polls: ['poll_id','group_id','question','options_json','created_by','created_at','status'],
  PollVotes: ['vote_id','poll_id','user_id','option_index','created_at'],
  Opportunities: ['opp_id','title','body','category','region','link','created_by','created_at','status'],
  Events: ['event_id','group_id','title','description','location','starts_at','capacity','created_by','created_at','status','reminded'],
  EventRsvps: ['rsvp_id','event_id','user_id','created_at','status'],
  Favorites: ['fav_id','user_id','post_id','created_at'],
  Settings: ['setting_key','value','updated_at'],
  VolunteerHours: ['hours_id','user_id','date','hours','activity','recorded_by','created_at','status'],
  Certificates: ['cert_id','user_id','code','hours','issued_at'],
  Resources: ['res_id','title','description','category','link','drive_file_id','file_name','mime_type','created_by','created_at','status'],
  Surveys: ['survey_id','group_id','title','description','questions_json','anonymous','created_by','created_at','status'],
  SurveyResponses: ['resp_id','survey_id','user_id','answers_json','created_at'],
  Warnings: ['warn_id','user_id','reason','created_by','created_at','status']
};
const MAX_POST_LENGTH = 5000;
const MAX_MEDIA_BYTES = 4 * 1024 * 1024;
const MAX_ATTACHMENTS = 3;
const MAX_DOC_BYTES = 10 * 1024 * 1024;
// Seules ces extensions sont acceptées ; le type est déduit de l'extension, jamais du navigateur.
const EXT_MIME = {jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp',
  mp3:'audio/mpeg',m4a:'audio/mp4',mp4:'audio/mp4',ogg:'audio/ogg',webm:'audio/webm',wav:'audio/wav',aac:'audio/aac',
  pdf:'application/pdf',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt:'application/vnd.ms-powerpoint',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt:'text/plain',csv:'text/csv',zip:'application/zip'};
var CLE_ = ''; // jeton du navigateur pour la requête en cours
var ADMSET_ = null; // administrateurs (mémorisés pendant une requête)

function doGet(e) {
  const page = HtmlService.createTemplateFromFile('index');
  const rawInvite = e && e.parameter && e.parameter.invite ? String(e.parameter.invite) : '';
  page.inviteToken = /^[A-Za-z0-9_-]{1,100}$/.test(rawInvite) ? rawInvite : '';
  return page.evaluate().setTitle('Global Bipoca AI Alliances').addMetaTag('viewport','width=device-width, initial-scale=1');
}

/** Point d'entrée unique appelé par la page : vérifie le jeton puis l'action. */
function api(token, name, args) {
  if (!/^[a-f0-9]{64}$/.test(String(token))) throw new Error('Session invalide. Rechargez la page.');
  CLE_ = token; ADMSET_ = null; SET_ = null;
  const actions = {getAppState,logout,startEmailVerification,verifyEmailCode,registerAccount,acceptInvite:acceptInvite_,
    getPublicGroups,joinGroup,leaveGroup,getGroupFeed,createGroupPost,editPost,getAttachmentData,toggleReaction,reportPost,
    getDirectory,getConversations,startConversation,getDirectMessages,sendDirectMessage,
    sendAdminMessage,getMyAdminMessages,
    createGroup,createInvite,getAdminData,adminRemovePost,reviewGroupMediaPost,setUserStatus,
    addBlockedContact,removeBlockedContact,reviewReport,replyAdminMessage,
    getMyProfile,updateProfile,updateGroup,archiveGroup,getGroupMembers,removeMember,setAdmin,
    setAvatar,removeAvatar,adminRemoveAvatar,getAvatars,askAssistant,createMeeting,getMeetings,endMeeting,
    createAnnouncement,getAnnouncements,deleteAnnouncement,getSupportInfo,
    startCall,respondCall,pollNews,getNotifications,markNotificationsRead,unreadCount,
    loginWithPassword,changePassword,setNewPassword,searchMembers,blockMember,unblockMember,getBlocked,deleteOwnPost,
    getGroupInfo,setGroupMute,createPoll,getPolls,votePoll,closePoll,createOpportunity,getOpportunities,closeOpportunity,reviewOpportunity,
    getMySessions,revokeSession,labelSession,exportMyData,deleteMyAccount,getAuditLog,
    createEvent,getEvents,rsvpEvent,cancelEvent,getEventAttendees,getBadges,getLeaderboard,pinPost,toggleFavorite,getFavorites,searchAll,translateText,
    getPublicInfo,getImpact,getSiteSettings,saveSiteSettings,logHours,adminLogHours,getMyHours,reviewHours,generateCertificate,verifyCertificate,
    addResource,getResources,getResourceFile,deleteResource,backupNow,getBackups,getMatches,createSurvey,getSurveys,submitSurvey,getSurveyResults,closeSurvey,
    warnUser,getWarnings,clearWarnings};
  Object.assign(actions, extraActions_(), {getMemberCard, getBannerTranslations});
  if (!Object.prototype.hasOwnProperty.call(actions, name)) throw new Error('Action inconnue.');
  args = args || [];
  if (name === 'startEmailVerification') requireInvite_(args[0], args[1]);
  if (name === 'registerAccount') requireInvite_(verifiedEmail_(), args[0] && args[0].inviteToken);
  const result=actions[name].apply(null,args);
  return result===undefined?null:JSON.parse(JSON.stringify(result));
}
function requireInvite_(email, invite) {
  email = String(email || '').trim().toLowerCase();
  if (email && (email === adminEmail_() || invitation_(String(invite || '')))) return;
  if (rows_('Users').some(u => String(u.google_email).toLowerCase() === email)) return;
  throw new Error('Un lien d’invitation valide est nécessaire pour vous inscrire.');
}
function acceptInvite_(token) {
  const user = activeUser_();
  return lock_(() => {
    const inv = invitation_(String(token || ''));
    if (!inv || !groupById_(inv.group_id) || isMember_(user.user_id, inv.group_id)) return {ok:false};
    append_('Memberships',{membership_id:id_(),user_id:user.user_id,group_id:inv.group_id,role:'MEMBER',joined_at:now_(),status:'ACTIVE'});
    updateRow_('invitation',inv._row,{use_count:Number(inv.use_count||0)+1});
    return {ok:true};
  });
}

function setup() {
  Object.assign(APP_SCHEMA, extraSchema_());
  const ss = spreadsheet_();
  Object.keys(APP_SCHEMA).forEach(name => {
    let sheet = ss.getSheetByName(name);
    if (!sheet) sheet = ss.insertSheet(name);
    const headers = APP_SCHEMA[name];
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1,1,1,headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
      return;
    }
    const existing = sheet.getRange(1,1,1,Math.max(1,sheet.getLastColumn())).getDisplayValues()[0].map(v => String(v).trim());
    const missing = headers.filter(h => existing.indexOf(h) < 0);
    if (missing.length) sheet.getRange(1,existing.length+1,1,missing.length).setValues([missing]);
    sheet.setFrozenRows(1);
  });
  PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', ss.getId());
  installCommunityScheduler_();
  installTriggers();
  try { MailApp.getRemainingDailyQuota(); } catch (e) {}
  return {ok:true, spreadsheetId:ss.getId(), sheets:Object.keys(APP_SCHEMA)};
}

function spreadsheet_() {
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID') || DEFAULT_SPREADSHEET_ID;
  return SpreadsheetApp.openById(id);
}
function prop_(key) { return PropertiesService.getScriptProperties().getProperty(key) || ''; }
function sha256_(value) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(value),Utilities.Charset.UTF_8).map(b=>('0'+((b+256)%256).toString(16)).slice(-2)).join(''); }
function currentKeyHash_() {
  if (!CLE_) throw new Error('Session invalide. Rechargez la page.');
  return sha256_(CLE_);
}
function verifiedEmail_() {
  const keyHash=currentKeyHash_(), now=Date.now();
  const session=rows_('AuthSessions').find(x=>x.session_key_hash===keyHash&&x.status==='ACTIVE'&&new Date(x.expires_at).getTime()>now);
  if(!session) return '';
  // Session durable : renouvelée automatiquement tant que l'appareil sert, donc plus de code demandé.
  if(new Date(session.expires_at).getTime()-now<335*86400000) updateRow_('AuthSessions',session._row,{expires_at:new Date(now+365*86400000).toISOString()});
  return String(session.google_email||'').trim().toLowerCase();
}
function logout() {
  const keyHash=currentKeyHash_();
  rows_('AuthSessions').filter(x=>x.session_key_hash===keyHash&&x.status==='ACTIVE').forEach(x=>updateRow_('AuthSessions',x._row,{status:'LOGGED_OUT'}));
  return {ok:true};
}
function adminEmail_() {
  return String(prop_('ADMIN_EMAIL') || Session.getEffectiveUser().getEmail() || '').trim().toLowerCase();
}
function now_() { return new Date().toISOString(); }
function id_() { return Utilities.getUuid(); }
function lock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try { return fn(); } finally { lock.releaseLock(); }
}
// Empêche qu'un texte saisi soit interprété comme une formule dans la feuille.
function safe_(v) { return typeof v === 'string' && (/^[=+\-@]/.test(v)||/^\d{4}-\d{2}-\d{2}$/.test(v)) ? "'" + v : v; }
function table_(name) {
  const sheet = spreadsheet_().getSheetByName(name);
  if (!sheet) throw new Error('Les feuilles de données ne sont pas préparées. Lancez setup() dans Apps Script.');
  const width = Math.max(sheet.getLastColumn(),1);
  const headers = sheet.getRange(1,1,1,width).getDisplayValues()[0].map(v => String(v).trim());
  return {sheet, headers};
}
function rows_(name) {
  const t = table_(name), last = t.sheet.getLastRow();
  if (last < 2) return [];
  return t.sheet.getRange(2,1,last-1,t.headers.length).getValues().map((values,i) => {
    const row = {_row:i+2};
    t.headers.forEach((h,j) => { if(h) row[h] = values[j]; });
    return row;
  });
}
function append_(name, obj) {
  const t = table_(name);
  const values = t.headers.map(h => safe_(Object.prototype.hasOwnProperty.call(obj,h) ? obj[h] : ''));
  t.sheet.appendRow(values);
}
function updateRow_(name, rowNumber, changes) {
  const t = table_(name), current = t.sheet.getRange(rowNumber,1,1,t.headers.length).getValues()[0];
  t.headers.forEach((h,i) => { if(Object.prototype.hasOwnProperty.call(changes,h)) current[i] = changes[h]; });
  t.sheet.getRange(rowNumber,1,1,t.headers.length).setValues([current.map(safe_)]);
}
function actor_() {
  const email = verifiedEmail_();
  if (!email) throw new Error('Vérifiez votre adresse e-mail pour continuer.');
  const domain = prop_('ALLOWED_DOMAIN').trim().toLowerCase();
  if (domain && email.split('@').pop() !== domain) throw new Error('Cette adresse ne fait pas partie du domaine autorisé.');
  return email;
}
function activeUser_() {
  const email = actor_();
  const user = rows_('Users').find(u => String(u.google_email||'').toLowerCase() === email);
  if (!user || user.status !== 'ACTIVE') throw new Error('Votre compte n’est pas encore actif.');
  return user;
}
// Administrateur = propriétaire (ADMIN_EMAIL) ou membre ayant un rôle ADMIN global (group_id vide).
function isAdminUser_(user) {
  if (String(user.google_email||'').toLowerCase()===adminEmail_()) return true;
  if (!ADMSET_) ADMSET_ = new Set(rows_('Memberships').filter(m=>m.role==='ADMIN'&&!m.group_id&&m.status==='ACTIVE').map(m=>m.user_id));
  return ADMSET_.has(user.user_id);
}
function admin_() {
  const user = activeUser_();
  if (!isAdminUser_(user)) throw new Error('Action réservée à l’administrateur de l’application.');
  return user;
}
function audit_(actor, action, targetType, targetId, details) {
  append_('AuditLog',{event_id:id_(),actor_user_id:actor.user_id,action,target_type:targetType,target_id:targetId,created_at:now_(),details_json:JSON.stringify(details||{})});
}
function userById_(userId) { return rows_('Users').find(u => u.user_id === userId); }
function groupById_(groupId) { return rows_('Groups').find(g => g.group_id === groupId && g.status === 'ACTIVE'); }
function isMember_(userId, groupId) { return rows_('Memberships').some(m => m.user_id === userId && m.group_id === groupId && m.status === 'ACTIVE'); }
function canReadPost_(user, post) {
  if (isAdminUser_(user)) return true;
  if (post.group_id) return isMember_(user.user_id,post.group_id);
  if (post.conversation_id) {
    const c=rows_('Conversations').find(x=>x.conversation_id===post.conversation_id&&x.status==='ACTIVE');
    return !!c && JSON.parse(c.participant_ids_json||'[]').includes(user.user_id);
  }
  return false;
}
function allowedPhone_(phone) {
  const digits=String(phone||'').replace(/[^0-9]/g,'');
  if (!digits) return true;
  return !rows_('BlockedContacts').some(c=>c.status==='ACTIVE'&&String(c.phone_e164||'').replace(/[^0-9]/g,'')===digits);
}
function invitation_(token) {
  if (!token) return null;
  const inv=rows_('invitation').find(x=>x.token_hash===sha256_(token)&&x.status==='ACTIVE');
  if (!inv || new Date(inv.expires_at).getTime()<Date.now() || Number(inv.use_count)>=Number(inv.max_uses)) return null;
  return inv;
}

// ───────── Modération automatique du texte (groupes, messages privés, modifications) ─────────
const SEXUAL_TERMS_ = ['porn','porno','pornographie','pornography','nude','nudes','nudite','nudity','sexuel','sexuelle','sexuels','sexual','sexually','sexe','xxx','erotique','erotic','masturbation','masturbate','orgasme','orgasm','vagin','vagina','penis','genitals','genital'];
const VIOLENCE_TERMS_ = ['je vais te tuer','je vais vous tuer','je vais te violer','tue toi','kill yourself','i will kill you','i ll kill you','i will rape you','mort aux'];
const HATE_TERMS_ = ['sale negre','sales negres','sale noir','sales noirs','sale arabe','sales arabes','sale juif','sales juifs','heil hitler'];
const INSULT_TERMS_ = ['salope','pute','encule','fdp','nique ta mere','connard','connasse'];
function normalizeText_(text) {
  return ' '+String(text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()+' ';
}
function isBlockedText_(text) {
  const n=normalizeText_(text);
  const extra=(prop_('BLOCKED_WORDS')+','+getSetting_('blocked_words')).split(',').map(x=>normalizeText_(x).trim()).filter(Boolean);
  return SEXUAL_TERMS_.concat(VIOLENCE_TERMS_,HATE_TERMS_,INSULT_TERMS_,extra).some(t=>n.indexOf(' '+t+' ')>=0);
}
function checkText_(text) {
  if (isBlockedText_(text)) throw new Error('Ce texte enfreint les règles de l’application (contenu sexuel, violent, haineux ou injurieux).');
}

// ───────── Connexion et compte ─────────
function getAppState() {
  const email=verifiedEmail_();
  if(!email) return {accountState:'VERIFY_EMAIL',email:''};
  const user=rows_('Users').find(u=>String(u.google_email||'').toLowerCase()===email);
  if (!user) return {email,accountState:'REGISTER'};
  if (user.status==='PENDING') return {email,accountState:'PENDING',displayName:user.display_name||''};
  if (user.status!=='ACTIVE') return {email,accountState:'DISABLED'};
  const groups=rows_('Memberships').filter(m=>m.user_id===user.user_id&&m.status==='ACTIVE').map(m=>groupById_(m.group_id)).filter(Boolean);
  return {email,userId:user.user_id,displayName:user.display_name,accountState:'ACTIVE',needsPassword:!user.password_hash,profileIncomplete:!(user.country&&user.region),isAdmin:isAdminUser_(user),groups:groups.map(g=>({id:g.group_id,name:g.name,description:g.description,parentId:g.parent_group_id||'',postMode:g.post_mode==='ADMINS'?'ADMINS':'ALL'}))};
}
function startEmailVerification(emailInput) {
  const email=String(emailInput||'').trim().toLowerCase(), keyHash=currentKeyHash_();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Saisissez une adresse e-mail valide.');
  if(!MailApp.getRemainingDailyQuota()) throw new Error('La limite quotidienne d’e-mails de vérification est atteinte. Réessayez plus tard.');
  const raw=String(parseInt(Utilities.getUuid().replace(/-/g,'').slice(0,8),16)%1000000).padStart(6,'0');
  const secret=PropertiesService.getScriptProperties();
  if(!secret.getProperty('AUTH_HASH_SECRET')) secret.setProperty('AUTH_HASH_SECRET',Utilities.getUuid()+Utilities.getUuid());
  const codeHash=sha256_(secret.getProperty('AUTH_HASH_SECRET')+'|'+keyHash+'|'+email+'|'+raw);
  const challengeId=id_(), expires=new Date(Date.now()+10*60*1000).toISOString();
  lock_(()=>{
    const all=rows_('AuthChallenges').filter(x=>String(x.google_email||'').toLowerCase()===email);
    if(all.some(x=>Date.now()-new Date(x.created_at).getTime()<60000)) throw new Error('Attendez une minute avant de demander un autre code.');
    if(all.filter(x=>Date.now()-new Date(x.created_at).getTime()<86400000).length>=5) throw new Error('Trop de demandes pour cette adresse. Réessayez demain.');
    append_('AuthChallenges',{challenge_id:challengeId,session_key_hash:keyHash,google_email:email,code_hash:codeHash,created_at:now_(),expires_at:expires,attempts:0,status:'OPEN'});
  });
  try { MailApp.sendEmail({to:email,subject:'BIPOCA – code de vérification',body:'Votre code BIPOCA est '+raw+'. Il expire dans 10 minutes. Si vous n’avez rien demandé, ignorez ce message.\nYour BIPOCA verification code is '+raw+'. It expires in 10 minutes.'}); }
  catch(e) { const c=rows_('AuthChallenges').find(x=>x.challenge_id===challengeId);if(c)updateRow_('AuthChallenges',c._row,{status:'SEND_FAILED'});throw new Error('L’e-mail de vérification n’a pas pu être envoyé. Vérifiez l’adresse.'); }
  return {ok:true};
}
function verifyEmailCode(emailInput,codeInput) {
  const email=String(emailInput||'').trim().toLowerCase(), code=String(codeInput||'').trim(), keyHash=currentKeyHash_();
  if(!/^\d{6}$/.test(code)) throw new Error('Saisissez le code à 6 chiffres.');
  return lock_(()=>{
    const c=rows_('AuthChallenges').filter(x=>x.session_key_hash===keyHash&&String(x.google_email||'').toLowerCase()===email&&x.status==='OPEN').sort((a,b)=>new Date(b.created_at)-new Date(a.created_at))[0];
    if(!c||new Date(c.expires_at).getTime()<Date.now()||Number(c.attempts)>=5) throw new Error('Code expiré ou invalide. Demandez un nouveau code.');
    const expected=sha256_(prop_('AUTH_HASH_SECRET')+'|'+keyHash+'|'+email+'|'+code);
    if(expected!==c.code_hash){updateRow_('AuthChallenges',c._row,{attempts:Number(c.attempts||0)+1});throw new Error('Code incorrect. Vérifiez le code et réessayez.');}
    rows_('AuthSessions').filter(x=>x.session_key_hash===keyHash&&x.status==='ACTIVE').forEach(x=>updateRow_('AuthSessions',x._row,{status:'REPLACED'}));
    updateRow_('AuthChallenges',c._row,{status:'USED'});
    append_('AuthSessions',{session_id:id_(),session_key_hash:keyHash,google_email:email,verified_at:now_(),expires_at:new Date(Date.now()+365*86400000).toISOString(),status:'ACTIVE',method:'CODE'});
    alertNewLogin_(email,'code e-mail',keyHash);
    return {ok:true};
  });
}
function registerAccount(form) {
  const email=actor_(), f=form||{}, phone=String(f.whatsappPhone||'').trim();
  const first=String(f.firstName||'').trim().slice(0,40), last=String(f.lastName||'').trim().slice(0,40);
  if (first.length<2||last.length<2) throw new Error('Saisissez votre prénom et votre nom (2 caractères minimum chacun).');
  const name=(first+' '+last).slice(0,80); checkText_(name);
  const birth=validBirth_(f.birthDate), gender=validGender_(f.gender);
  const country=cleanPlace_(f.country,'pays'), region=cleanPlace_(f.region,'région'), city=cleanPlace_(f.city,'ville');
  validPassword_(f.password); if(f.password!==f.passwordConfirm) throw new Error('Les deux mots de passe ne sont pas identiques.');
  if (f.consent!==true) throw new Error('Vous devez accepter l’avis de confidentialité pour créer votre compte.');
  if (phone && !/^\+?[0-9 ()-]{7,24}$/.test(phone)) throw new Error('Le numéro WhatsApp n’a pas un format valide.');
  if (phone && f.whatsappOptIn!==true) throw new Error('Cochez le consentement WhatsApp ou retirez le numéro.');
  if (!allowedPhone_(phone)) throw new Error('Ce numéro figure dans la liste d’exclusion de l’organisation.');
  return lock_(()=>{
    if (rows_('Users').some(u=>String(u.google_email||'').toLowerCase()===email)) throw new Error('Cette adresse est déjà enregistrée.');
    const invite=invitation_(String(f.inviteToken||'')), isFirstAdmin=email===adminEmail_();
    if(!isFirstAdmin&&!invite) throw new Error('Un lien d’invitation valide est nécessaire pour vous inscrire.');
    const userId=id_(), timestamp=now_();
    append_('Users',{user_id:userId,google_email:email,display_name:name,status:'ACTIVE',joined_at:timestamp,consent_at:timestamp,whatsapp_phone:phone,whatsapp_opt_in_at:phone?timestamp:'',
      first_name:first,last_name:last,birth_date:birth,gender,country,region,city,bio:'',discoverable:false,password_hash:pwHash_(f.password)});
    if (isFirstAdmin) append_('Memberships',{membership_id:id_(),user_id:userId,group_id:'',role:'ADMIN',joined_at:timestamp,status:'ACTIVE'});
    if (invite) {
      updateRow_('invitation',invite._row,{use_count:Number(invite.use_count||0)+1});
      if (groupById_(invite.group_id)) append_('Memberships',{membership_id:id_(),user_id:userId,group_id:invite.group_id,role:'MEMBER',joined_at:timestamp,status:'ACTIVE'});
    }
    audit_({user_id:userId},'REGISTER','Users',userId,{whatsappOptIn:!!phone});
    return {status:'ACTIVE',displayName:name};
  });
}
// ───────── Groupes ─────────
function getPublicGroups() {
  const user=activeUser_(); return rows_('Groups').filter(g=>g.status==='ACTIVE'&&(isAdminUser_(user)||isMember_(user.user_id,g.group_id))).map(g=>({id:g.group_id,name:g.name,description:g.description||'',parentId:g.parent_group_id||'',member:isMember_(user.user_id,g.group_id)}));
}
function joinGroup(groupId) {
  const user=activeUser_(), group=groupById_(String(groupId||'')); if(!group) throw new Error('Sous-groupe introuvable.');
  if(isMember_(user.user_id,group.group_id)) return {ok:true};
  if(!isAdminUser_(user)) throw new Error('On rejoint un groupe uniquement sur invitation.');
  lock_(()=>append_('Memberships',{membership_id:id_(),user_id:user.user_id,group_id:group.group_id,role:'MEMBER',joined_at:now_(),status:'ACTIVE'}));
  audit_(user,'JOIN_GROUP','Groups',group.group_id); return {ok:true};
}
function leaveGroup(groupId) {
  const user=activeUser_(); if(isAdminUser_(user)) throw new Error('L’administrateur ne peut pas quitter un groupe.');
  const m=rows_('Memberships').find(x=>x.user_id===user.user_id&&x.group_id===groupId&&x.status==='ACTIVE');
  if(m){updateRow_('Memberships',m._row,{status:'LEFT'});audit_(user,'LEAVE_GROUP','Groups',groupId);} return {ok:true};
}
function createGroup(data) {
  const user=admin_(), name=String(data&&data.name||'').trim().slice(0,80), description=String(data&&data.description||'').trim().slice(0,500), parent=String(data&&data.parentId||'');
  if(name.length<2) throw new Error('Le nom doit faire au moins 2 caractères.'); if(parent&&!groupById_(parent)) throw new Error('Groupe parent introuvable.');
  checkText_(name+' '+description);
  const gid=id_();append_('Groups',{group_id:gid,name,description,parent_group_id:parent,created_by:user.user_id,created_at:now_(),status:'ACTIVE'});
  append_('Memberships',{membership_id:id_(),user_id:user.user_id,group_id:gid,role:'ADMIN',joined_at:now_(),status:'ACTIVE'});audit_(user,'CREATE_GROUP','Groups',gid,{name,parent});return {ok:true,id:gid};
}
function createInvite(groupId,days,maxUses) {
  const user=admin_(), group=groupById_(String(groupId||'')); if(!group)throw new Error('Groupe introuvable.');
  const token=Utilities.getUuid().replace(/-/g,'')+Utilities.getUuid().replace(/-/g,'');
  const expiry=new Date(Date.now()+Math.min(Math.max(Number(days)||14,1),90)*86400000).toISOString(), uses=Math.min(Math.max(Number(maxUses)||100,1),1000);
  append_('invitation',{invitation_id:id_(),group_id:group.group_id,created_by:user.user_id,token_hash:sha256_(token),expires_at:expiry,max_uses:uses,use_count:0,created_at:now_(),status:'ACTIVE'});
  audit_(user,'CREATE_INVITE','Groups',group.group_id,{expiresAt:expiry,maxUses:uses});
  const url=ScriptApp.getService().getUrl()+'?invite='+encodeURIComponent(token);
  return {url,groupName:group.name};
}

// ───────── Publications ─────────
function messages_() { return rows_('Posts'); }
function visibleTo_(p,user) { return p.status==='ACTIVE'||(p.status==='PENDING_REVIEW'&&(p.author_user_id===user.user_id||isAdminUser_(user))); }
function getGroupFeed(groupId,beforeId) {
  const user=activeUser_();if(!isMember_(user.user_id,String(groupId))) throw new Error('Vous devez rejoindre ce sous-groupe pour consulter ses échanges.');
  const all=messages_().filter(p=>p.group_id===groupId&&visibleTo_(p,user));
  const end=beforeId?all.findIndex(p=>p.post_id===String(beforeId)):all.length;
  if(end<0)return [];
  return presentPosts_(all.slice(Math.max(0,end-100),end),user);
}
function presentPosts_(posts,user) {
  if(!posts.length)return [];
  const authors=new Map(rows_('Users').map(u=>[u.user_id,u]));
  const attachments=new Map(),reactions=new Map();
  rows_('Attachments').forEach(a=>{if(!attachments.has(a.post_id))attachments.set(a.post_id,[]);attachments.get(a.post_id).push(a)});
  rows_('Reactions').forEach(r=>{if(!reactions.has(r.post_id))reactions.set(r.post_id,[]);reactions.get(r.post_id).push(r)});
  return posts.map(p=>presentPost_(p,user,{authors,attachments,reactions}));
}
function presentPost_(post,user,context) {
  const author=context?context.authors.get(post.author_user_id):userById_(post.author_user_id);
  const files=context?(context.attachments.get(post.post_id)||[]):rows_('Attachments').filter(a=>a.post_id===post.post_id);
  const attachments=files.filter(a=>a.status==='ACTIVE'||(a.status==='PENDING_REVIEW'&&(a.uploaded_by===user.user_id||isAdminUser_(user))))
    .map(a=>({id:a.attachment_id,name:a.file_name,mimeType:a.mime_type,size:Number(a.size_bytes||0)}));
  const reactions=context?(context.reactions.get(post.post_id)||[]):rows_('Reactions').filter(r=>r.post_id===post.post_id);
  const counts={};reactions.forEach(r=>{counts[r.emoji]=(counts[r.emoji]||0)+1});
  return {id:post.post_id,groupId:post.group_id||'',conversationId:post.conversation_id||'',parentId:post.parent_post_id||'',body:post.status==='DELETED'?'':(post.body||''),deleted:post.status==='DELETED',pinned:isTrue_(post.pinned),status:post.status||'ACTIVE',createdAt:post.created_at,editedAt:post.edited_at||'',authorId:post.author_user_id,authorName:author?author.display_name:'Membre',mine:post.author_user_id===user.user_id,attachments,reactions:counts,myReactions:reactions.filter(r=>r.user_id===user.user_id).map(r=>r.emoji)};
}
function createGroupPost(groupId,body,files,parentId) { return createPost_({groupId:String(groupId||''),body:String(body||''),files:files||[],parentId:String(parentId||'')}); }
function createPost_(input) {
  const user=activeUser_(), groupId=input.groupId||'', convId=input.conversationId||'', body=String(input.body||'').trim(), files=normalizeFiles_(input.files||[]);
  if (!groupId&&!convId) throw new Error('Choisissez un sous-groupe ou une conversation.');
  if (groupId&&!isMember_(user.user_id,groupId)) throw new Error('Vous devez être membre du sous-groupe.');
  if (groupId) { const gs=groupById_(groupId); if(gs&&gs.post_mode==='ADMINS'&&!isAdminUser_(user)) throw new Error('Seuls les administrateurs peuvent écrire dans ce groupe.');
    if(gs&&files.length&&gs.allow_files!==''&&gs.allow_files!==undefined&&!isTrue_(gs.allow_files)) throw new Error('Les fichiers sont désactivés dans ce groupe.');
    const slow=Number(gs&&gs.slow_mode||0);
    if(slow>0&&!isAdminUser_(user)){ const last=messages_().filter(x=>x.group_id===groupId&&x.author_user_id===user.user_id).slice(-1)[0]; const el=last?(Date.now()-new Date(last.created_at).getTime())/1000:999999;
      if(el<slow) throw new Error('Mode lent : patientez encore '+Math.ceil(slow-el)+' secondes avant d’écrire.'); } }
  const conversation=convId?rows_('Conversations').find(c=>c.conversation_id===convId&&c.status==='ACTIVE'):null;
  if(convId&&(!conversation||!JSON.parse(conversation.participant_ids_json||'[]').includes(user.user_id))) throw new Error('Cette conversation n’est pas accessible.');
  if(conversation){const other=JSON.parse(conversation.participant_ids_json||'[]').find(x=>x!==user.user_id); if(other&&blockedIds_(user.user_id).has(other)) throw new Error('Vous ne pouvez plus écrire à ce membre.');}
  const parent=input.parentId?messages_().find(p=>p.post_id===input.parentId&&p.status==='ACTIVE'):null;
  if(input.parentId&&(!parent||!canReadPost_(user,parent)||parent.group_id!==groupId||parent.conversation_id!==convId)) throw new Error('Le message auquel vous répondez est inaccessible.');
  if(body.length>MAX_POST_LENGTH) throw new Error('Le message dépasse 5 000 caractères.');
  if(files.length>MAX_ATTACHMENTS) throw new Error('Trois fichiers maximum par message.');
  if(!body&&!files.length) throw new Error('Écrivez un message ou joignez un fichier.');
  checkText_(body);
  // Les images et sons des membres (groupes ET messages privés) attendent la validation de l'administrateur.
  const postStatus = files.length && !isAdminUser_(user) ? 'PENDING_REVIEW' : 'ACTIVE';
  const postId=id_(), timestamp=now_();
  lock_(()=>{
    append_('Posts',{post_id:postId,group_id:groupId,author_user_id:user.user_id,body,created_at:timestamp,status:postStatus,conversation_id:convId,parent_post_id:input.parentId||''});
    files.forEach(f=>{
      const bytes=Utilities.base64Decode(f.base64), blob=Utilities.newBlob(bytes,f.mimeType,String(f.name||'fichier').replace(/[\\/:*?"<>|]/g,'_').slice(0,120));
      const file=mediaFolder_().createFile(blob); file.setSharing(DriveApp.Access.PRIVATE,DriveApp.Permission.NONE);
      append_('Attachments',{attachment_id:id_(),post_id:postId,drive_file_id:file.getId(),mime_type:f.mimeType,file_name:blob.getName(),size_bytes:bytes.length,uploaded_by:user.user_id,created_at:timestamp,status:postStatus});
    });
    if(convId) updateRow_('Conversations',conversation._row,{updated_at:timestamp});
  });
  if(convId&&postStatus==='ACTIVE') JSON.parse(conversation.participant_ids_json||'[]').filter(x=>x!==user.user_id).forEach(i=>notify_(i,'DM','💬 '+user.display_name,body.slice(0,80)||'📎'));
  if(postStatus==='ACTIVE'&&body) notifyMentions_(user,body,groupId,conversation);
  return {ok:true,postId,status:postStatus};
}
/** Modifier le texte d'un message : son auteur, ou l'administrateur. */
function editPost(postId,body) {
  const user=activeUser_(), p=messages_().find(x=>x.post_id===String(postId||'')&&(x.status==='ACTIVE'||x.status==='PENDING_REVIEW'));
  if(!p) throw new Error('Message introuvable.');
  if(p.author_user_id!==user.user_id&&!isAdminUser_(user)) throw new Error('Vous ne pouvez modifier que vos propres messages.');
  const text=String(body||'').trim();
  if(!text) throw new Error('Le message ne peut pas être vide.');
  if(text.length>MAX_POST_LENGTH) throw new Error('Le message dépasse 5 000 caractères.');
  checkText_(text);
  updateRow_('Posts',p._row,{body:text,edited_at:now_()});
  audit_(user,'EDIT_POST','Posts',p.post_id,{byAdmin:p.author_user_id!==user.user_id});
  return {ok:true};
}
function normalizeFiles_(list) {
  if(list.length>MAX_ATTACHMENTS) throw new Error('Trois fichiers maximum par message.');
  return list.map(f=>{
    const name=String(f.name||'fichier').replace(/[\\/:*?"<>|]/g,'_').slice(0,120), ext=(name.split('.').pop()||'').toLowerCase(), mime=EXT_MIME[ext];
    if(!mime||name.indexOf('.')<0) throw new Error('Format refusé. Autorisés : images, audio, PDF, Word, Excel, PowerPoint, TXT, CSV et ZIP.');
    if(!f.base64) throw new Error('Fichier vide.');
    const size=Utilities.base64Decode(f.base64).length, max=/^(image|audio)\//.test(mime)?MAX_MEDIA_BYTES:MAX_DOC_BYTES;
    if(size>max) throw new Error('« '+name+' » dépasse '+(max/1048576)+' Mo.');
    return {name,mimeType:mime,base64:f.base64};
  });
}
function mediaFolder_() {
  const folderId=prop_('MEDIA_FOLDER_ID');
  if(folderId) {
    const selected=DriveApp.getFolderById(folderId);
    if(selected.getSharingAccess()!==DriveApp.Access.PRIVATE) throw new Error('Le dossier média configuré n’est pas privé. Choisissez un dossier Drive privé.');
    return selected;
  }
  const p=PropertiesService.getScriptProperties(); let id=p.getProperty('MEDIA_FOLDER_CREATED');
  if(id) {try{return DriveApp.getFolderById(id);}catch(e){}}
  const folder=DriveApp.createFolder('BIPOCA Social Media — fichiers privés'); p.setProperty('MEDIA_FOLDER_CREATED',folder.getId()); return folder;
}
function getAttachmentData(attachmentId) {
  const user=activeUser_(), att=rows_('Attachments').find(a=>a.attachment_id===attachmentId&&(a.status==='ACTIVE'||(a.status==='PENDING_REVIEW'&&(a.uploaded_by===user.user_id||isAdminUser_(user)))));
  if(!att) throw new Error('Fichier introuvable.'); const post=messages_().find(p=>p.post_id===att.post_id);
  if(!post||!canReadPost_(user,post)||(post.status!=='ACTIVE'&&!visibleTo_(post,user))) throw new Error('Vous n’êtes pas autorisé à ouvrir ce fichier.');
  const blob=DriveApp.getFileById(att.drive_file_id).getBlob(), bytes=blob.getBytes();
  if(bytes.length>MAX_DOC_BYTES) throw new Error('Fichier trop volumineux pour le téléchargement.');
  return {mimeType:att.mime_type||blob.getContentType(),base64:Utilities.base64Encode(bytes),name:blob.getName()};
}
function toggleReaction(postId,emoji) {
  const user=activeUser_(), post=messages_().find(p=>p.post_id===postId&&p.status==='ACTIVE');
  if(!post||!canReadPost_(user,post)) throw new Error('Message inaccessible.');
  if(!['👍','❤️','😂','👏','🙏'].includes(emoji)) throw new Error('Réaction non prise en charge.');
  const old=rows_('Reactions').find(r=>r.post_id===postId&&r.user_id===user.user_id&&r.emoji===emoji);
  if(old){table_('Reactions').sheet.deleteRow(old._row);}else append_('Reactions',{reaction_id:id_(),post_id:postId,user_id:user.user_id,emoji,created_at:now_()});
  return {ok:true};
}
function reportPost(postId,reason) {
  const user=activeUser_(), post=messages_().find(p=>p.post_id===postId&&p.status==='ACTIVE');
  if(!post||!canReadPost_(user,post)) throw new Error('Message inaccessible.');
  const note=String(reason||'').trim().slice(0,500); if(!note) throw new Error('Indiquez brièvement le motif du signalement.');
  append_('Reports',{report_id:id_(),post_id:postId,reported_by:user.user_id,reason:note,created_at:now_(),status:'OPEN'}); return {ok:true};
}

// ───────── Messages privés ─────────
function getDirectory() {
  const user=activeUser_(), memberships=rows_('Memberships').filter(m=>m.user_id===user.user_id&&m.status==='ACTIVE').map(m=>m.group_id);
  const ids=new Set(rows_('Memberships').filter(m=>memberships.includes(m.group_id)&&m.status==='ACTIVE').map(m=>m.user_id));
  return rows_('Users').filter(u=>u.status==='ACTIVE'&&u.user_id!==user.user_id&&ids.has(u.user_id)).map(u=>({id:u.user_id,name:u.display_name}));
}
function getConversations() {
  const user=activeUser_(), all=messages_();
  return rows_('Conversations').filter(c=>c.status==='ACTIVE'&&JSON.parse(c.participant_ids_json||'[]').includes(user.user_id)).map(c=>{
    const ids=JSON.parse(c.participant_ids_json||'[]'), self=ids.length===1, otherId=self?user.user_id:ids.find(x=>x!==user.user_id), other=userById_(otherId);
    const latest=all.filter(p=>p.conversation_id===c.conversation_id&&(p.status==='ACTIVE'||p.status==='DELETED')).slice(-1)[0];
    const myAt=(JSON.parse(c.read_json||'{}')[user.user_id])||'', unread=self?0:all.filter(p=>p.conversation_id===c.conversation_id&&p.status==='ACTIVE'&&p.author_user_id!==user.user_id&&String(p.created_at)>String(myAt)).length;
    return {id:c.conversation_id,otherId,self,unread,name:self?'Mes notes':(other?other.display_name:'Membre'),lastMessage:latest?(latest.status==='DELETED'?'🚫 Message supprimé':(latest.body||'📎')):'',lastAt:latest?latest.created_at:c.created_at,updatedAt:c.updated_at};
  }).sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));
}
function startConversation(otherUserId) {
  const user=activeUser_(), oid=String(otherUserId||''); let ids, label;
  if(oid===user.user_id){ ids=[user.user_id]; label='Mes notes'; }
  else {
    const other=userById_(oid); if(!other||other.status!=='ACTIVE') throw new Error('Membre introuvable.');
    if(!canMessage_(user,other)) throw new Error('Vous ne pouvez pas écrire à ce membre : il est bloqué, ou il n’apparaît pas dans la recherche et ne partage aucun groupe avec vous.');
    ids=[user.user_id,other.user_id].sort(); label=other.display_name;
  }
  let c=rows_('Conversations').find(x=>x.status==='ACTIVE'&&JSON.stringify(JSON.parse(x.participant_ids_json||'[]').slice().sort())===JSON.stringify(ids.slice().sort()));
  if(!c){const cid=id_();append_('Conversations',{conversation_id:cid,participant_ids_json:JSON.stringify(ids),created_at:now_(),updated_at:now_(),status:'ACTIVE'});c=rows_('Conversations').find(x=>x.conversation_id===cid);}
  return {id:c.conversation_id,name:label,otherId:oid};
}
function getDirectMessages(conversationId,beforeId) {
  const user=activeUser_(),c=rows_('Conversations').find(x=>x.conversation_id===conversationId&&x.status==='ACTIVE');
  if(!c||!JSON.parse(c.participant_ids_json||'[]').includes(user.user_id))throw new Error('Conversation inaccessible.');
  const ids=JSON.parse(c.participant_ids_json||'[]'),peer=ids.find(x=>x!==user.user_id),rd=JSON.parse(c.read_json||'{}'),peerAt=peer?(rd[peer]||''):'';
  const all=messages_().filter(p=>p.conversation_id===conversationId&&(p.status==='ACTIVE'||p.status==='DELETED'||(p.status==='PENDING_REVIEW'&&p.author_user_id===user.user_id)));
  const end=beforeId?all.findIndex(p=>p.post_id===String(beforeId)):all.length;
  if(end<0)return [];
  const page=all.slice(Math.max(0,end-150),end),list=presentPosts_(page,user);
  list.forEach((x,i)=>{x.readByPeer=!!peerAt&&page[i].author_user_id===user.user_id&&isoDate_(page[i].created_at)<=isoDate_(peerAt)});
  if(!beforeId&&(!rd[user.user_id]||Date.now()-new Date(rd[user.user_id]).getTime()>3000)){rd[user.user_id]=now_();updateRow_('Conversations',c._row,{read_json:JSON.stringify(rd)});}
  return list;
}
function sendDirectMessage(conversationId,body,files,parentId) { return createPost_({conversationId:String(conversationId||''),body:String(body||''),files:files||[],parentId:String(parentId||'')}); }

// ───────── Contacter l'administration ─────────
function sendAdminMessage(subject,body) {
  const user=activeUser_(), s=String(subject||'').trim().slice(0,120), b=String(body||'').trim().slice(0,2000);
  if(!s||!b) throw new Error('Indiquez un objet et un message.');
  checkText_(s+' '+b);
  lock_(()=>{
    const today=rows_('AdminMessages').filter(m=>m.user_id===user.user_id&&Date.now()-new Date(m.created_at).getTime()<86400000);
    if(today.length>=5) throw new Error('Limite atteinte : 5 messages par jour à l’administration.');
    append_('AdminMessages',{message_id:id_(),user_id:user.user_id,subject:s,body:b,created_at:now_(),status:'OPEN',reply:'',replied_at:''});
  });
  try { MailApp.sendEmail({to:adminEmail_(),subject:'BIPOCA – message de '+user.display_name,body:s+'\n\n'+b+'\n\nRépondez depuis Administration > Messages.'}); } catch(e) {}
  return {ok:true};
}
function getMyAdminMessages() {
  const user=activeUser_();
  return rows_('AdminMessages').filter(m=>m.user_id===user.user_id).reverse().map(m=>({id:m.message_id,subject:m.subject,body:m.body,createdAt:m.created_at,status:m.status,reply:m.reply||''}));
}
function replyAdminMessage(messageId,reply) {
  const user=admin_(), m=rows_('AdminMessages').find(x=>x.message_id===String(messageId||'')), text=String(reply||'').trim().slice(0,2000);
  if(!m) throw new Error('Message introuvable.'); if(!text) throw new Error('Écrivez une réponse.');
  updateRow_('AdminMessages',m._row,{status:'ANSWERED',reply:text,replied_at:now_()});
  const author=userById_(m.user_id);
  if(author) try { MailApp.sendEmail({to:String(author.google_email),subject:'BIPOCA – réponse de l’administration',body:text}); } catch(e) {}
  notify_(m.user_id,'ADMIN','📩 Réponse de l’administration',text.slice(0,80));
  audit_(user,'REPLY_ADMIN_MESSAGE','AdminMessages',m.message_id);
  return {ok:true};
}

// ───────── Administration ─────────
function getAdminDataBase_() {
  const user=admin_(), activeGroups=rows_('Groups').filter(g=>g.status==='ACTIVE');
  const pendingPosts=messages_().filter(p=>p.status==='PENDING_REVIEW').map(p=>{const x=presentPost_(p,user);x.groupName=p.group_id?((groupById_(p.group_id)||{}).name||'Groupe'):'Message privé';return x;});
  const adminMessages=rows_('AdminMessages').filter(m=>m.status==='OPEN').map(m=>{const u=userById_(m.user_id);return {id:m.message_id,from:u?u.display_name:'Membre',subject:m.subject,body:m.body,createdAt:m.created_at};});
  return {users:rows_('Users').map(u=>({id:u.user_id,email:u.google_email,name:u.display_name,status:u.status,joinedAt:u.joined_at,phone:u.whatsapp_phone||'',isAdmin:isAdminUser_(u),owner:String(u.google_email||'').toLowerCase()===adminEmail_(),plan:u.plan==='PREMIUM'?'PREMIUM':'FREE',hasAvatar:!!u.avatar_data})),groups:activeGroups.map(g=>({id:g.group_id,name:g.name,description:g.description||'',parentId:g.parent_group_id||''})),pendingPosts,adminMessages,blockedContacts:rows_('BlockedContacts').filter(c=>c.status==='ACTIVE').map(c=>({id:c.contact_id,phone:c.phone_e164,reason:c.reason||''})),reports:rows_('Reports').filter(r=>r.status==='OPEN').map(r=>{const p=messages_().find(x=>x.post_id===r.post_id),author=p?userById_(p.author_user_id):null;return {id:r.report_id,postId:r.post_id,reason:r.reason,createdAt:r.created_at,message:p?p.body:'Message supprimé',author:author?author.display_name:'Membre'};})};
}
function adminRemovePost(postId) {
  const user=admin_(), p=messages_().find(x=>x.post_id===String(postId||'')&&(x.status==='ACTIVE'||x.status==='PENDING_REVIEW'));
  if(!p) throw new Error('Message introuvable ou déjà supprimé.');
  updateRow_('Posts',p._row,{status:'REMOVED'});
  trashPostAttachments_(p.post_id);
  audit_(user,'ADMIN_REMOVE_POST','Posts',p.post_id,{groupId:p.group_id||'',conversationId:p.conversation_id||''});
  return {ok:true};
}
function trashPostAttachments_(postId) {
  rows_('Attachments').filter(a=>a.post_id===postId&&(a.status==='ACTIVE'||a.status==='PENDING_REVIEW')).forEach(a=>{
    updateRow_('Attachments',a._row,{status:'REMOVED'});
    try { DriveApp.getFileById(a.drive_file_id).setTrashed(true); } catch(e) {}
  });
}
function reviewGroupMediaPost(postId,approve) {
  const user=admin_(), p=messages_().find(x=>x.post_id===String(postId||'')&&x.status==='PENDING_REVIEW');
  if(!p) throw new Error('Publication introuvable ou déjà traitée.');
  const status=approve===true?'ACTIVE':'REMOVED';
  updateRow_('Posts',p._row,{status});
  if(approve===true) rows_('Attachments').filter(a=>a.post_id===p.post_id&&a.status==='PENDING_REVIEW').forEach(a=>updateRow_('Attachments',a._row,{status}));
  else trashPostAttachments_(p.post_id);
  audit_(user,approve===true?'APPROVE_MEDIA_POST':'REJECT_MEDIA_POST','Posts',p.post_id,{groupId:p.group_id||''});
  return {ok:true,status};
}
function setUserStatus(userId,status) {
  const actor=admin_(), allowed=['ACTIVE','SUSPENDED','BLOCKED'];if(!allowed.includes(status))throw new Error('Statut invalide.');
  const target=userById_(userId);if(!target)throw new Error('Utilisateur introuvable.');
  if(target.user_id===actor.user_id&&status!=='ACTIVE')throw new Error('Vous ne pouvez pas désactiver votre propre compte.');
  if(String(target.google_email).toLowerCase()===adminEmail_()&&status!=='ACTIVE') throw new Error('Le propriétaire de l’application ne peut pas être désactivé.');
  updateRow_('Users',target._row,{status,blocked_at:status==='BLOCKED'?now_():''});audit_(actor,'SET_USER_STATUS','Users',userId,{status});return {ok:true};
}
function addBlockedContact(phone,reason) {
  const user=admin_(), p=String(phone||'').replace(/[\s()-]/g,''); if(!/^\+[1-9][0-9]{6,14}$/.test(p))throw new Error('Utilisez un numéro international comme +243…');
  if(rows_('BlockedContacts').some(c=>c.status==='ACTIVE'&&c.phone_e164===p))return {ok:true};
  append_('BlockedContacts',{contact_id:id_(),phone_e164:p,reason:String(reason||'').trim().slice(0,300),status:'ACTIVE',created_at:now_(),created_by:user.user_id});return {ok:true};
}
function removeBlockedContact(contactId) { admin_();const c=rows_('BlockedContacts').find(x=>x.contact_id===contactId&&x.status==='ACTIVE');if(c)updateRow_('BlockedContacts',c._row,{status:'REMOVED'});return {ok:true}; }
function reviewReport(reportId,hidePost) {
  const user=admin_(),r=rows_('Reports').find(x=>x.report_id===reportId&&x.status==='OPEN');if(!r)throw new Error('Signalement introuvable.');
  updateRow_('Reports',r._row,{status:'REVIEWED',reviewed_by:user.user_id,reviewed_at:now_()});
  if(hidePost===true){const p=messages_().find(x=>x.post_id===r.post_id);if(p){updateRow_('Posts',p._row,{status:'REMOVED'});trashPostAttachments_(p.post_id);}}
  audit_(user,'REVIEW_REPORT','Reports',reportId,{hidePost:hidePost===true});return {ok:true};
}

// ───────── Profil, paramètres des groupes, administrateurs ─────────
function getMyProfile() {
  const u=activeUser_(); return {id:u.user_id,name:u.display_name,email:u.google_email,phone:String(u.whatsapp_phone||''),optIn:!!u.whatsapp_opt_in_at,plan:u.plan==='PREMIUM'?'PREMIUM':'FREE'};
}
function updateProfile(form) {
  const u=activeUser_(), name=String(form&&form.displayName||'').trim().slice(0,80), phone=String(form&&form.whatsappPhone||'').trim();
  if (name.length<2) throw new Error('Saisissez un nom d’affichage de 2 à 80 caractères.');
  checkText_(name);
  if (phone && !/^\+?[0-9 ()-]{7,24}$/.test(phone)) throw new Error('Le numéro WhatsApp n’a pas un format valide.');
  if (phone && form.whatsappOptIn!==true) throw new Error('Cochez le consentement WhatsApp ou retirez le numéro.');
  if (!allowedPhone_(phone)) throw new Error('Ce numéro figure dans la liste d’exclusion de l’organisation.');
  return lock_(()=>{
    updateRow_('Users',u._row,{display_name:name,whatsapp_phone:phone,whatsapp_opt_in_at:phone?(u.whatsapp_opt_in_at||now_()):''});
    audit_(u,'UPDATE_PROFILE','Users',u.user_id); return {ok:true,displayName:name};
  });
}
function updateGroup(groupId,data) {
  const user=admin_(), g=groupById_(String(groupId||'')); if(!g) throw new Error('Groupe introuvable.');
  const d=data||{}, name=String(d.name||'').trim().slice(0,80), description=String(d.description||'').trim().slice(0,500);
  const rules=d.rules===undefined?String(g.rules||''):String(d.rules||'').trim().slice(0,500);
  if(name.length<2) throw new Error('Le nom doit faire au moins 2 caractères.');
  checkText_(name+' '+description+' '+rules);
  const ch={name,description,rules};
  if(d.postMode==='ADMINS'||d.postMode==='ALL') ch.post_mode=d.postMode;
  if(typeof d.allowFiles==='boolean') ch.allow_files=d.allowFiles;
  if(d.slowMode!==undefined&&[0,30,60,300].indexOf(Number(d.slowMode))>=0) ch.slow_mode=Number(d.slowMode);
  updateRow_('Groups',g._row,ch); audit_(user,'UPDATE_GROUP','Groups',g.group_id,{name}); return {ok:true};
}
function archiveGroup(groupId) {
  const user=admin_(), g=groupById_(String(groupId||'')); if(!g) throw new Error('Groupe introuvable.');
  updateRow_('Groups',g._row,{status:'ARCHIVED'}); audit_(user,'ARCHIVE_GROUP','Groups',g.group_id); return {ok:true};
}
function getGroupMembers(groupId) {
  admin_(); if(!groupById_(String(groupId||''))) throw new Error('Groupe introuvable.');
  return rows_('Memberships').filter(m=>m.group_id===groupId&&m.status==='ACTIVE').map(m=>{const u=userById_(m.user_id);return u?{userId:u.user_id,name:u.display_name,email:u.google_email,admin:isAdminUser_(u)}:null;}).filter(Boolean);
}
function removeMember(groupId,userId) {
  const actor=admin_(), t=userById_(String(userId||'')); if(!t) throw new Error('Membre introuvable.');
  if(isAdminUser_(t)) throw new Error('Un administrateur ne peut pas être retiré d’un groupe.');
  const m=rows_('Memberships').find(x=>x.user_id===t.user_id&&x.group_id===String(groupId||'')&&x.status==='ACTIVE');
  if(m){updateRow_('Memberships',m._row,{status:'REMOVED'});audit_(actor,'REMOVE_MEMBER','Groups',groupId,{userId:t.user_id});}
  return {ok:true};
}
/** Un administrateur peut nommer un autre administrateur (et le retirer, sauf le propriétaire). */
function setAdmin(userId,makeAdmin) {
  const actor=admin_(), t=userById_(String(userId||''));
  if(!t||t.status!=='ACTIVE') throw new Error('Utilisateur introuvable ou inactif.');
  if(String(t.google_email).toLowerCase()===adminEmail_()) throw new Error('Le propriétaire reste toujours administrateur.');
  if(t.user_id===actor.user_id) throw new Error('Vous ne pouvez pas modifier votre propre rôle.');
  return lock_(()=>{
    const m=rows_('Memberships').find(x=>x.user_id===t.user_id&&!x.group_id&&x.role==='ADMIN');
    if(makeAdmin===true){ if(m) updateRow_('Memberships',m._row,{status:'ACTIVE'}); else append_('Memberships',{membership_id:id_(),user_id:t.user_id,group_id:'',role:'ADMIN',joined_at:now_(),status:'ACTIVE'}); }
    else if(m) updateRow_('Memberships',m._row,{status:'REVOKED'});
    ADMSET_=null; audit_(actor,makeAdmin===true?'ADD_ADMIN':'REMOVE_ADMIN','Users',t.user_id); return {ok:true};
  });
}

// ───────── Photo de profil ─────────
function setAvatar(dataUrl,largeDataUrl) {
  const u=activeUser_(), thumb=String(dataUrl||''), full=String(largeDataUrl||'');
  const jpeg=/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/;
  if(!jpeg.test(thumb)||thumb.length>40000) throw new Error('Miniature invalide.');
  if(!full) { updateRow_('Users',u._row,{avatar_data:thumb,avatar_file_id:''});retireProfilePhoto_(u.avatar_file_id);return {ok:true}; }
  if(!jpeg.test(full)||full.length>6000000) throw new Error('Photo trop lourde ou invalide.');
  if(!table_('Users').headers.includes('avatar_file_id')) throw new Error('Exécutez setup() pour préparer la colonne des photos.');
  const bytes=Utilities.base64Decode(full.split(',')[1]);
  const file=mediaFolder_().createFile(Utilities.newBlob(bytes,'image/jpeg','profil-'+id_()+'.jpg'));
  updateRow_('Users',u._row,{avatar_data:thumb,avatar_file_id:file.getId()});retireProfilePhoto_(u.avatar_file_id);
  audit_(u,'SET_AVATAR','Users',u.user_id);return {ok:true};
}
function removeAvatar() { const u=activeUser_();updateRow_('Users',u._row,{avatar_data:'',avatar_file_id:''});retireProfilePhoto_(u.avatar_file_id);return {ok:true}; }
function adminRemoveAvatar(userId) {
  const a=admin_(), t=userById_(String(userId||'')); if(!t) throw new Error('Utilisateur introuvable.');
  updateRow_('Users',t._row,{avatar_data:'',avatar_file_id:''});retireProfilePhoto_(t.avatar_file_id);audit_(a,'ADMIN_REMOVE_AVATAR','Users',t.user_id);return {ok:true};
}
function getAvatars(ids) {
  activeUser_(); const want=new Set((ids||[]).slice(0,60).map(String)), out={};
  rows_('Users').forEach(u=>{ if(want.has(u.user_id)&&u.avatar_data) out[u.user_id]=String(u.avatar_data); });
  return out;
}

// ───────── Réunions vidéo (Jitsi Meet, ouvert dans un nouvel onglet) ─────────
function createMeeting(groupId,title,startsAt) {
  const user=activeUser_(), gid=String(groupId||''), t=String(title||'').trim().slice(0,120);
  if(!groupById_(gid)) throw new Error('Groupe introuvable.');
  if(!isAdminUser_(user)&&!isMember_(user.user_id,gid)) throw new Error('Vous devez être membre du groupe.');
  if(t.length<3) throw new Error('Donnez un titre d’au moins 3 caractères.');
  checkText_(t);
  let start=''; if(startsAt){const d=new Date(startsAt); if(isNaN(d.getTime())) throw new Error('Date invalide.'); start=d.toISOString();}
  const room='BIPOCA-'+Utilities.getUuid().replace(/-/g,'').slice(0,16), mid=id_();
  append_('Meetings',{meeting_id:mid,group_id:gid,title:t,room,starts_at:start,created_by:user.user_id,created_at:now_(),status:'ACTIVE'});
  rows_('Memberships').filter(x=>x.group_id===gid&&x.status==='ACTIVE'&&x.user_id!==user.user_id&&!isTrue_(x.muted)).forEach(x=>notify_(x.user_id,'MEETING','📹 '+t,(groupById_(gid)||{}).name||''));
  audit_(user,'CREATE_MEETING','Meetings',mid,{groupId:gid}); return {ok:true,id:mid};
}
function getMeetings() {
  const user=activeUser_(), admin=isAdminUser_(user), mine=new Set(rows_('Memberships').filter(m=>m.user_id===user.user_id&&m.status==='ACTIVE').map(m=>m.group_id)), cutoff=Date.now()-86400000;
  return rows_('Meetings').filter(m=>m.status==='ACTIVE'&&(admin||mine.has(m.group_id))&&(!m.starts_at||new Date(m.starts_at).getTime()>cutoff)).map(m=>{
    const g=groupById_(m.group_id), u=userById_(m.created_by);
    return g?{id:m.meeting_id,title:m.title,groupName:g.name,url:'https://meet.jit.si/'+m.room,startsAt:m.starts_at||'',by:u?u.display_name:'Membre',canEnd:m.created_by===user.user_id||admin}:null;
  }).filter(Boolean).sort((a,b)=>String(a.startsAt||'9').localeCompare(String(b.startsAt||'9')));
}
function endMeeting(meetingId) {
  const user=activeUser_(), m=rows_('Meetings').find(x=>x.meeting_id===String(meetingId||'')&&x.status==='ACTIVE');
  if(!m) throw new Error('Réunion introuvable.'); if(m.created_by!==user.user_id&&!isAdminUser_(user)) throw new Error('Seul l’organisateur ou un administrateur peut terminer la réunion.');
  updateRow_('Meetings',m._row,{status:'ENDED'}); return {ok:true};
}

// ───────── Assistant IA (API Anthropic) ─────────
const AI_SYSTEM_ = 'Tu es l’assistant de Global Bipoca AI Alliances, un réseau d’entraide autour de la protection de l’environnement, de la technologie et de l’aide humanitaire. Réponds dans la langue de l’utilisateur, de façon claire, concise et bienveillante. N’invente pas de faits : dis quand tu n’es pas sûr. Refuse les contenus sexuels, violents, haineux ou illégaux. Ne demande jamais de données personnelles ni de mots de passe.';
/** Assistant IA gratuit pour tous les membres : API Gemini (offre gratuite) si GEMINI_API_KEY est défini, sinon Anthropic. */
function askAssistant(history,question) {
  activeUser_(); const q=String(question||'').trim().slice(0,2000); if(!q) throw new Error('Posez une question.');
  if(!prop_('GEMINI_API_KEY')) return {reply:faqAnswer_(q),remaining:null,mode:'faq'};
  const r=communityAI('assistant',q,'',''); return {reply:r.text,remaining:null,mode:'ai'};
}
// ───────── Annonces, formules Premium ─────────
function createAnnouncement(title,body,pub) {
  const user=admin_(), t=String(title||'').trim().slice(0,120), b=String(body||'').trim().slice(0,2000);
  if(t.length<3||!b) throw new Error('Indiquez un titre et un texte.'); checkText_(t+' '+b);
  append_('Announcements',{announcement_id:id_(),title:t,body:b,created_by:user.user_id,created_at:now_(),status:'ACTIVE',public:pub===true}); return {ok:true};
}
function getAnnouncements() {
  activeUser_(); return rows_('Announcements').filter(a=>a.status==='ACTIVE').slice(-5).reverse().map(a=>({id:a.announcement_id,title:a.title,body:a.body,createdAt:a.created_at}));
}
function deleteAnnouncement(id) {
  admin_(); const a=rows_('Announcements').find(x=>x.announcement_id===String(id||'')); if(a) updateRow_('Announcements',a._row,{status:'REMOVED'}); return {ok:true};
}
function setPlan(userId,plan) {
  const actor=admin_(), t=userById_(String(userId||'')); if(!t) throw new Error('Utilisateur introuvable.');
  if(plan!=='FREE'&&plan!=='PREMIUM') throw new Error('Formule invalide.');
  updateRow_('Users',t._row,{plan}); audit_(actor,'SET_PLAN','Users',t.user_id,{plan}); return {ok:true};
}
function getSupportInfo() { activeUser_(); return {aiEnabled:true,aiMode:prop_('GEMINI_API_KEY')?'ai':'faq'}; }
function getAdminData() {
  const d=getAdminDataBase_(), us=d.users;
  d.pendingOpps=rows_('Opportunities').filter(o=>o.status==='PENDING').map(o=>{const u=userById_(o.created_by);return {id:o.opp_id,title:o.title,body:o.body,category:o.category,region:o.region||'',link:o.link||'',by:u?u.display_name:'Membre'};});
  d.pendingHours=rows_('VolunteerHours').filter(h=>h.status==='PENDING').map(h=>{const u=userById_(h.user_id);return {id:h.hours_id,name:u?u.display_name:'Membre',date:String(h.date),hours:Number(h.hours),activity:h.activity};});
  d.stats={members:us.filter(u=>u.status==='ACTIVE').length,pending:us.filter(u=>u.status==='PENDING').length,groups:d.groups.length,posts:messages_().filter(p=>p.status==='ACTIVE').length,premium:us.filter(u=>u.plan==='PREMIUM').length,reports:d.reports.length};
  return d;
}

// ───────── Notifications et appels vocaux / vidéo (Jitsi Meet) ─────────
function notify_(userId,type,title,body) {
  append_('Notifications',{notif_id:id_(),user_id:userId,type,title:String(title).slice(0,120),body:String(body||'').slice(0,200),created_at:now_(),read_at:''});
  try { CacheService.getScriptCache().put('n:'+userId,'1',21600); } catch(e) {}
}
function callUrl_(room,type) { return 'https://meet.jit.si/'+room+(type==='voice'?'#config.startWithVideoMuted=true':''); }
function startCall(userId,type) {
  const user=activeUser_(), t=userById_(String(userId||''));
  if(type!=='voice'&&type!=='video') throw new Error('Type d’appel invalide.');
  if(!t||t.status!=='ACTIVE'||t.user_id===user.user_id) throw new Error('Membre introuvable.');
  if(!canMessage_(user,t)) throw new Error('Vous ne pouvez pas appeler ce membre.');
  if(rows_('Calls').filter(c=>c.caller_id===user.user_id&&Date.now()-new Date(c.created_at).getTime()<3600000).length>=10) throw new Error('Trop d’appels en une heure. Réessayez plus tard.');
  const room='BIPOCA-call-'+Utilities.getUuid().replace(/-/g,'').slice(0,16), cid=id_();
  append_('Calls',{call_id:cid,caller_id:user.user_id,callee_id:t.user_id,type,room,created_at:now_(),status:'RINGING'});
  notify_(t.user_id,'CALL','📞 '+user.display_name+(type==='video'?' (appel vidéo)':' (appel vocal)'),'Appel entrant');
  return {id:cid,url:callUrl_(room,type)};
}
function respondCall(callId,accept) {
  const user=activeUser_(), c=rows_('Calls').find(x=>x.call_id===String(callId||''));
  if(!c||c.callee_id!==user.user_id||c.status!=='RINGING') throw new Error('Appel introuvable ou déjà traité.');
  if(Date.now()-new Date(c.created_at).getTime()>90000) { updateRow_('Calls',c._row,{status:'MISSED'}); throw new Error('Cet appel a expiré.'); }
  updateRow_('Calls',c._row,{status:accept===true?'ACCEPTED':'DECLINED'});
  return {ok:true,url:accept===true?callUrl_(c.room,c.type):''};
}
/** Appelé régulièrement par la page : très léger tant qu'aucune nouveauté (simple lecture du cache). */
function pollNews() {
  const user=activeUser_(), cache=CacheService.getScriptCache(), k='n:'+user.user_id;
  if(!cache.get(k)) return {fresh:false,unread:0,calls:[]};
  const calls=rows_('Calls').filter(c=>c.callee_id===user.user_id&&c.status==='RINGING'&&Date.now()-new Date(c.created_at).getTime()<60000).map(c=>{const u=userById_(c.caller_id);return {id:c.call_id,from:u?u.display_name:'Membre',fromId:c.caller_id,type:c.type};});
  const unread=rows_('Notifications').filter(n=>n.user_id===user.user_id&&!n.read_at).length;
  if(!calls.length) cache.remove(k);
  return {fresh:true,unread,calls};
}
function unreadCount() { const u=activeUser_(); return rows_('Notifications').filter(n=>n.user_id===u.user_id&&!n.read_at).length; }
function getNotifications() {
  const u=activeUser_(), mine=rows_('Notifications').filter(n=>n.user_id===u.user_id);
  return {unread:mine.filter(n=>!n.read_at).length,items:mine.slice(-30).reverse().map(n=>({id:n.notif_id,type:n.type,title:n.title,body:n.body,createdAt:n.created_at,read:!!n.read_at}))};
}
function markNotificationsRead() {
  const u=activeUser_(), t=now_();
  rows_('Notifications').filter(n=>n.user_id===u.user_id&&!n.read_at).forEach(n=>updateRow_('Notifications',n._row,{read_at:t}));
  try { CacheService.getScriptCache().remove('n:'+u.user_id); } catch(e) {}
  return {ok:true};
}

// ───────── Mot de passe, profil complet, recherche par région, blocage ─────────
const MIN_AGE_DEFAULT_ = 16;
function int_(v) { return (v===null||v===undefined||v===''||typeof v==='boolean'||Array.isArray(v))?NaN:Number(v); }
function normPlace_(v) { return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim(); }
function normCountry_(v) {
  const n=normPlace_(v).replace(/[-’']/g,' ').replace(/\s+/g,' ').trim(), A={'rdc':'rd congo','drc':'rd congo','republique democratique du congo':'rd congo','congo kinshasa':'rd congo','democratic republic of the congo':'rd congo','congo brazzaville':'congo brazzaville','republique du congo':'congo brazzaville','usa':'etats unis','united states':'etats unis','etats unis d amerique':'etats unis','uk':'royaume uni','united kingdom':'royaume uni'};
  return A[n]||n;
}
function isTrue_(v) { return v===true||String(v).toUpperCase()==='TRUE'; }
function cleanPlace_(v,label) {
  const t=String(v||'').trim().slice(0,60); if(t.length<2) throw new Error('Indiquez votre '+label+'.'); checkText_(t); return t;
}
function validGender_(g) { g=String(g||''); if(['F','M','X'].indexOf(g)<0) throw new Error('Choisissez votre genre.'); return g; }
function validBirth_(v) {
  const t=String(v instanceof Date?v.toISOString().slice(0,10):v||''); if(!/^\d{4}-\d{2}-\d{2}$/.test(t)) throw new Error('Indiquez votre date de naissance.');
  const d=new Date(t+'T00:00:00Z'), now=new Date(), min=Number(prop_('MIN_AGE')||MIN_AGE_DEFAULT_);
  if(isNaN(d.getTime())) throw new Error('Date de naissance invalide.');
  let age=now.getUTCFullYear()-d.getUTCFullYear(); if(now.getUTCMonth()<d.getUTCMonth()||(now.getUTCMonth()===d.getUTCMonth()&&now.getUTCDate()<d.getUTCDate())) age--;
  if(age<min) throw new Error('Vous devez avoir au moins '+min+' ans pour utiliser l’application.'); if(age>120) throw new Error('Date de naissance invalide.');
  return t;
}
function validPassword_(pw) {
  pw=String(pw||''); if(pw.length<8||pw.length>72||!/[A-Za-z]/.test(pw)||!/\d/.test(pw)) throw new Error('Le mot de passe doit contenir 8 caractères minimum, avec au moins une lettre et un chiffre.');
}
function pwHash_(pw,saltIn) {
  const P=PropertiesService.getScriptProperties(); if(!P.getProperty('AUTH_HASH_SECRET')) P.setProperty('AUTH_HASH_SECRET',Utilities.getUuid()+Utilities.getUuid());
  const salt=saltIn||Utilities.getUuid().replace(/-/g,'').slice(0,16); let h=sha256_(salt+'|'+P.getProperty('AUTH_HASH_SECRET')+'|'+pw);
  for(let i=0;i<1500;i++) h=sha256_(h+salt); return salt+'$'+h;
}
function checkPw_(pw,stored) { const salt=String(stored||'').split('$')[0]; return !!salt&&pwHash_(String(pw||''),salt)===String(stored); }
function bumpFail_(u) {
  const f=Number(u.login_fails||0)+1; updateRow_('Users',u._row,{login_fails:f>=5?0:f,locked_until:f>=5?new Date(Date.now()+15*60000).toISOString():''});
}
function revokeOtherSessions_(email) {
  const k=currentKeyHash_(); rows_('AuthSessions').filter(x=>String(x.google_email).toLowerCase()===email&&x.status==='ACTIVE'&&x.session_key_hash!==k).forEach(x=>updateRow_('AuthSessions',x._row,{status:'REVOKED'}));
}
/** Connexion habituelle (autre appareil) : e-mail + mot de passe. La première connexion reste par code reçu par e-mail. */
function loginWithPassword(emailInput,pw) {
  const email=String(emailInput||'').trim().toLowerCase(), keyHash=currentKeyHash_();
  return lock_(()=>{
    const u=rows_('Users').find(x=>String(x.google_email||'').toLowerCase()===email);
    if(!u) throw new Error('E-mail ou mot de passe incorrect.');
    if(!u.password_hash) throw new Error('Première connexion : cliquez sur « Recevoir un code » pour créer votre mot de passe.');
    if(u.locked_until&&new Date(u.locked_until).getTime()>Date.now()) throw new Error('Trop d’essais. Réessayez dans 15 minutes.');
    if(!checkPw_(pw,u.password_hash)) { bumpFail_(u); throw new Error('E-mail ou mot de passe incorrect.'); }
    rows_('AuthSessions').filter(x=>x.session_key_hash===keyHash&&x.status==='ACTIVE').forEach(x=>updateRow_('AuthSessions',x._row,{status:'REPLACED'}));
    append_('AuthSessions',{session_id:id_(),session_key_hash:keyHash,google_email:email,verified_at:now_(),expires_at:new Date(Date.now()+365*86400000).toISOString(),status:'ACTIVE',method:'PASSWORD'});
    alertNewLogin_(email,'mot de passe',keyHash);
    updateRow_('Users',u._row,{login_fails:0,locked_until:''}); return {ok:true};
  });
}
function changePassword(oldPw,newPw) {
  const u=activeUser_();
  if(u.locked_until&&new Date(u.locked_until).getTime()>Date.now()) throw new Error('Trop d’essais. Réessayez dans 15 minutes.');
  if(u.password_hash&&!checkPw_(oldPw,u.password_hash)) { bumpFail_(u); throw new Error('Mot de passe actuel incorrect.'); }
  validPassword_(newPw);
  updateRow_('Users',u._row,{password_hash:pwHash_(newPw),login_fails:0,locked_until:''}); revokeOtherSessions_(String(u.google_email).toLowerCase());
  audit_(u,'CHANGE_PASSWORD','Users',u.user_id); return {ok:true};
}
/** Créer / réinitialiser le mot de passe sans l'ancien : uniquement juste après une vérification par code e-mail. */
function setNewPassword(newPw) {
  const u=activeUser_(), k=currentKeyHash_();
  const recent=rows_('AuthSessions').some(x=>x.session_key_hash===k&&x.status==='ACTIVE'&&x.method==='CODE'&&Date.now()-new Date(x.verified_at).getTime()<15*60000);
  if(u.password_hash&&!recent) throw new Error('Pour changer votre mot de passe, indiquez l’ancien ou demandez un code par e-mail.');
  validPassword_(newPw);
  updateRow_('Users',u._row,{password_hash:pwHash_(newPw),login_fails:0,locked_until:''}); revokeOtherSessions_(String(u.google_email).toLowerCase());
  audit_(u,'SET_PASSWORD','Users',u.user_id); return {ok:true};
}
function getMyProfile() {
  const u=activeUser_(), parts=String(u.display_name||'').split(' ');
  const bd=u.birth_date instanceof Date?u.birth_date.toISOString().slice(0,10):String(u.birth_date||'');
  return {id:u.user_id,firstName:u.first_name||parts[0]||'',lastName:u.last_name||parts.slice(1).join(' '),name:u.display_name,email:u.google_email,birthDate:bd,gender:u.gender||'',country:u.country||'',region:u.region||'',city:u.city||'',bio:u.bio||'',discoverable:isTrue_(u.discoverable),phone:String(u.whatsapp_phone||''),optIn:!!u.whatsapp_opt_in_at,plan:u.plan==='PREMIUM'?'PREMIUM':'FREE',hasPassword:!!u.password_hash,skills:u.skills||'',interests:u.interests||'',mentoring:u.mentoring||''};
}
function updateProfile(form) {
  const u=activeUser_(), f=form||{}, phone=String(f.whatsappPhone||'').trim();
  const first=String(f.firstName||'').trim().slice(0,40), last=String(f.lastName||'').trim().slice(0,40);
  if(first.length<2||last.length<2) throw new Error('Saisissez votre prénom et votre nom (2 caractères minimum chacun).');
  const name=(first+' '+last).slice(0,80); checkText_(name);
  const birth=validBirth_(f.birthDate), gender=validGender_(f.gender), country=cleanPlace_(f.country,'pays'), region=cleanPlace_(f.region,'région'), city=cleanPlace_(f.city,'ville');
  const bio=String(f.bio||'').trim().slice(0,200); checkText_(bio);
  if (phone && !/^\+?[0-9 ()-]{7,24}$/.test(phone)) throw new Error('Le numéro WhatsApp n’a pas un format valide.');
  if (phone && f.whatsappOptIn!==true) throw new Error('Cochez le consentement WhatsApp ou retirez le numéro.');
  if (!allowedPhone_(phone)) throw new Error('Ce numéro figure dans la liste d’exclusion de l’organisation.');
  return lock_(()=>{
    updateRow_('Users',u._row,Object.assign(profileExtras_(f),{display_name:name,first_name:first,last_name:last,birth_date:birth,gender,country,region,city,bio,discoverable:f.discoverable===true,whatsapp_phone:phone,whatsapp_opt_in_at:phone?(u.whatsapp_opt_in_at||now_()):''}));
    audit_(u,'UPDATE_PROFILE','Users',u.user_id); return {ok:true,displayName:name};
  });
}
function blockedIds_(uid) {
  const out=new Set(); rows_('MemberBlocks').filter(b=>b.status==='ACTIVE'&&(b.user_id===uid||b.blocked_id===uid)).forEach(b=>out.add(b.user_id===uid?b.blocked_id:b.user_id)); return out;
}
function sharesGroup_(a,b) {
  const mine=new Set(rows_('Memberships').filter(m=>m.user_id===a&&m.group_id&&m.status==='ACTIVE').map(m=>m.group_id));
  return rows_('Memberships').some(m=>m.user_id===b&&m.group_id&&m.status==='ACTIVE'&&mine.has(m.group_id));
}
/** Écrire / appeler : pas de blocage, et soit un groupe en commun, soit un profil visible dans la recherche. */
function canMessage_(me,t) {
  if(blockedIds_(me.user_id).has(t.user_id)) return false;
  return isAdminUser_(me)||sharesGroup_(me.user_id,t.user_id)||isTrue_(t.discoverable);
}
function searchMembers(query,scope,skill) {
  const me=activeUser_(), q=normPlace_(query), sk=normPlace_(skill), sc=['region','country','all'].indexOf(scope)>=0?scope:'region';
  if(sc!=='all'&&(!me.country||(sc==='region'&&!me.region))) throw new Error('Complétez d’abord votre pays et votre région dans votre profil.');
  const mc=normCountry_(me.country), mr=normPlace_(me.region), blocked=blockedIds_(me.user_id);
  return rows_('Users').filter(u=>{
    if(u.status!=='ACTIVE'||u.user_id===me.user_id||blocked.has(u.user_id)) return false;
    if(!(isTrue_(u.discoverable)||sharesGroup_(me.user_id,u.user_id)||isAdminUser_(me))) return false;
    if(sc!=='all'&&normCountry_(u.country)!==mc) return false;
    if(sc==='region'&&normPlace_(u.region)!==mr) return false;
    if(sk&&normPlace_((u.skills||'')+' '+(u.interests||'')).indexOf(sk)<0) return false;
    return !q||normPlace_(u.display_name+' '+u.city).indexOf(q)>=0;
  }).slice(0,40).map(u=>({id:u.user_id,name:u.display_name,city:u.city||'',region:u.region||'',country:u.country||'',bio:String(u.bio||'').slice(0,120),skills:String(u.skills||'').slice(0,120),mentoring:u.mentoring||''}));
}
function blockMember(userId) {
  const me=activeUser_(), t=userById_(String(userId||'')); if(!t||t.user_id===me.user_id) throw new Error('Membre introuvable.');
  if(!rows_('MemberBlocks').some(b=>b.user_id===me.user_id&&b.blocked_id===t.user_id&&b.status==='ACTIVE')) append_('MemberBlocks',{block_id:id_(),user_id:me.user_id,blocked_id:t.user_id,created_at:now_(),status:'ACTIVE'});
  return {ok:true};
}
function unblockMember(userId) {
  const me=activeUser_(); rows_('MemberBlocks').filter(b=>b.user_id===me.user_id&&b.blocked_id===String(userId||'')&&b.status==='ACTIVE').forEach(b=>updateRow_('MemberBlocks',b._row,{status:'REMOVED'})); return {ok:true};
}
function getBlocked() {
  const me=activeUser_(); return rows_('MemberBlocks').filter(b=>b.user_id===me.user_id&&b.status==='ACTIVE').map(b=>{const u=userById_(b.blocked_id);return {id:b.blocked_id,name:u?u.display_name:'Membre'};});
}
/** Supprimer son propre message (comme WhatsApp : « Message supprimé » dans une discussion). */
function deleteOwnPost(postId) {
  const u=activeUser_(), p=messages_().find(x=>x.post_id===String(postId||'')&&(x.status==='ACTIVE'||x.status==='PENDING_REVIEW'));
  if(!p||p.author_user_id!==u.user_id) throw new Error('Vous ne pouvez supprimer que vos propres messages.');
  updateRow_('Posts',p._row,{status:'DELETED'}); trashPostAttachments_(p.post_id); audit_(u,'DELETE_OWN_POST','Posts',p.post_id); return {ok:true};
}
function faqAnswer_(q) {
  const n=normalizeText_(q), faq=[
    [['mot de passe','password','connexion','connecter'],'Mot de passe : à la première connexion, vous recevez un code par e-mail. Ensuite connectez-vous avec votre e-mail et votre mot de passe. Pour le changer : Profil > Sécurité. Mot de passe oublié : « Recevoir un code » sur l’écran de connexion.'],
    [['inscri','invitation','invite','rejoindre'],'L’inscription et l’accès à un groupe se font uniquement sur invitation : demandez un lien à un administrateur, ouvrez-le, saisissez votre e-mail et le code reçu, puis remplissez le formulaire.'],
    [['appel','video','vocal','camera','micro'],'Pour appeler : Discussions > ouvrez une conversation > 📞 ou 📹. L’appel s’ouvre dans un nouvel onglet et votre navigateur demandera l’accès à la caméra et au micro.'],
    [['photo','avatar','profil'],'Profil > modifiez vos informations et ajoutez une photo. Cochez « Apparaître dans la recherche » pour que les membres de votre région vous trouvent.'],
    [['region','chercher','recherche','personne'],'Discussions > Nouvelle discussion : cherchez des membres de votre région ou de votre pays (après avoir renseigné votre localisation dans le profil).'],
    [['theme','sombre','luminosite','mode'],'Profil > Apparence : thème clair/sombre et réglage de la luminosité.'],
    [['verrou','pin','code secret'],'Profil > Verrouillage : définissez un code PIN pour verrouiller l’application, comme WhatsApp Web.'],
    [['supprimer','modifier','message'],'Dans une discussion, appuyez sur ✏️ pour modifier ou 🗑 pour supprimer vos propres messages.'],
    [['admin','aide','contact','probleme'],'Onglet Contact : écrivez à l’administration, qui vous répondra dans l’application.'],
    [['notification','alerte'],'Onglet Alertes : vos notifications. Autorisez les notifications du navigateur depuis cette page si possible.']];
  const hit=faq.find(e=>e[0].some(k=>n.indexOf(' '+k)>=0||n.indexOf(k)>=0));
  return (hit?hit[1]:'Je suis l’assistant d’aide de l’application. Posez-moi une question sur : mot de passe, invitation, appels, profil, recherche de membres, thème, verrouillage, messages.')+'\n\n(Le mode d’aide intégré est actif. L’assistant IA complet s’active lorsque l’administrateur ajoute une clé.)';
}

// ───────── Infos et paramètres de groupe (visibles par les membres) ─────────
function getGroupInfo(groupId) {
  const user=activeUser_(), gid=String(groupId||''), g=groupById_(gid); if(!g) throw new Error('Groupe introuvable.');
  const admin=isAdminUser_(user), mem=rows_('Memberships').filter(m=>m.group_id===gid&&m.status==='ACTIVE');
  const mine=mem.find(m=>m.user_id===user.user_id); if(!mine&&!admin) throw new Error('Vous devez être membre du groupe.');
  const members=mem.map(m=>userById_(m.user_id)).filter(u=>u&&u.status==='ACTIVE').map(u=>({id:u.user_id,name:u.display_name,admin:isAdminUser_(u)}));
  return {id:g.group_id,name:g.name,description:g.description||'',rules:g.rules||'',created:g.created_at,postMode:g.post_mode==='ADMINS'?'ADMINS':'ALL',allowFiles:g.allow_files===''||g.allow_files===undefined||isTrue_(g.allow_files),slowMode:Number(g.slow_mode||0),members,count:members.length,muted:!!mine&&isTrue_(mine.muted),canAdmin:admin};
}
function setGroupMute(groupId,muted) {
  const user=activeUser_(), m=rows_('Memberships').find(x=>x.user_id===user.user_id&&x.group_id===String(groupId||'')&&x.status==='ACTIVE');
  if(!m) throw new Error('Vous n’êtes pas membre de ce groupe.'); updateRow_('Memberships',m._row,{muted:muted===true}); return {ok:true};
}
// ───────── Sondages de groupe ─────────
function createPoll(groupId,question,options) {
  const user=activeUser_(), gid=String(groupId||''), g=groupById_(gid); if(!g) throw new Error('Groupe introuvable.');
  if(!isAdminUser_(user)&&!isMember_(user.user_id,gid)) throw new Error('Vous devez être membre du groupe.');
  if(g.post_mode==='ADMINS'&&!isAdminUser_(user)) throw new Error('Seuls les administrateurs peuvent publier dans ce groupe.');
  const q=String(question||'').trim().slice(0,200); if(q.length<3) throw new Error('Posez une question d’au moins 3 caractères.');
  const opts=(options||[]).map(o=>String(o||'').trim().slice(0,80)).filter(Boolean); if(opts.length<2||opts.length>6) throw new Error('Indiquez entre 2 et 6 choix.');
  checkText_(q+' '+opts.join(' '));
  const pid=id_(); append_('Polls',{poll_id:pid,group_id:gid,question:q,options_json:JSON.stringify(opts),created_by:user.user_id,created_at:now_(),status:'ACTIVE'});
  audit_(user,'CREATE_POLL','Polls',pid); return {ok:true,id:pid};
}
function getPolls(groupId) {
  const user=activeUser_(), gid=String(groupId||''); if(!isAdminUser_(user)&&!isMember_(user.user_id,gid)) throw new Error('Vous devez être membre du groupe.');
  const votes=rows_('PollVotes');
  return rows_('Polls').filter(p=>p.group_id===gid&&p.status!=='REMOVED').slice(-10).reverse().map(p=>{
    const opts=JSON.parse(p.options_json||'[]'), vs=votes.filter(v=>v.poll_id===p.poll_id), mine=vs.find(v=>v.user_id===user.user_id);
    return {id:p.poll_id,question:p.question,options:opts,counts:opts.map((o,i)=>vs.filter(v=>Number(v.option_index)===i).length),total:vs.length,mine:mine?Number(mine.option_index):-1,closed:p.status==='CLOSED',canClose:p.created_by===user.user_id||isAdminUser_(user)};
  });
}
function votePoll(pollId,optionIndex) {
  const user=activeUser_(), p=rows_('Polls').find(x=>x.poll_id===String(pollId||'')&&x.status==='ACTIVE'); if(!p) throw new Error('Sondage introuvable ou terminé.');
  if(!isAdminUser_(user)&&!isMember_(user.user_id,p.group_id)) throw new Error('Vous devez être membre du groupe.');
  const opts=JSON.parse(p.options_json||'[]'), i=int_(optionIndex); if(!(Number.isInteger(i)&&i>=0&&i<opts.length)) throw new Error('Choix invalide.');
  return lock_(()=>{ const v=rows_('PollVotes').find(x=>x.poll_id===p.poll_id&&x.user_id===user.user_id);
    if(v) updateRow_('PollVotes',v._row,{option_index:i,created_at:now_()}); else append_('PollVotes',{vote_id:id_(),poll_id:p.poll_id,user_id:user.user_id,option_index:i,created_at:now_()}); return {ok:true}; });
}
function closePoll(pollId) {
  const user=activeUser_(), p=rows_('Polls').find(x=>x.poll_id===String(pollId||'')&&x.status==='ACTIVE'); if(!p) throw new Error('Sondage introuvable.');
  if(p.created_by!==user.user_id&&!isAdminUser_(user)) throw new Error('Seul l’auteur ou un administrateur peut terminer le sondage.');
  updateRow_('Polls',p._row,{status:'CLOSED'}); return {ok:true};
}
// ───────── Opportunités (emploi, bénévolat, formation, événements) ─────────
const OPP_CATS_=['EMPLOI','BENEVOLAT','FORMATION','EVENEMENT','AUTRE'];
function createOpportunity(f) {
  const user=activeUser_(), d=f||{}, title=String(d.title||'').trim().slice(0,120), body=String(d.body||'').trim().slice(0,1500), region=String(d.region||'').trim().slice(0,60), link=String(d.link||'').trim().slice(0,300);
  if(title.length<4) throw new Error('Donnez un titre d’au moins 4 caractères.'); if(body.length<10) throw new Error('Décrivez l’opportunité (10 caractères minimum).');
  if(OPP_CATS_.indexOf(d.category)<0) throw new Error('Choisissez une catégorie.'); if(link&&!/^https:\/\//.test(link)) throw new Error('Le lien doit commencer par https://');
  checkText_(title+' '+body+' '+region);
  const admin=isAdminUser_(user), status=admin?'ACTIVE':'PENDING', oid=id_();
  append_('Opportunities',{opp_id:oid,title,body,category:d.category,region,link,created_by:user.user_id,created_at:now_(),status}); audit_(user,'CREATE_OPPORTUNITY','Opportunities',oid);
  if(!admin) try { MailApp.sendEmail({to:adminEmail_(),subject:'BIPOCA – opportunité à valider',body:title+'\n\n'+body}); } catch(e) {}
  return {ok:true,status};
}
function getOpportunities(category,regionOnly) {
  const me=activeUser_(), mr=normPlace_(me.region), admin=isAdminUser_(me);
  return rows_('Opportunities').filter(o=>o.status==='ACTIVE'&&(!category||o.category===category)&&(!regionOnly||!o.region||normPlace_(o.region)===mr)).slice(-60).reverse().map(o=>{
    const u=userById_(o.created_by); return {id:o.opp_id,title:o.title,body:o.body,category:o.category,region:o.region||'',link:o.link||'',by:u?u.display_name:'Membre',createdAt:o.created_at,canClose:o.created_by===me.user_id||admin}; });
}
function closeOpportunity(id) {
  const me=activeUser_(), o=rows_('Opportunities').find(x=>x.opp_id===String(id||'')&&(x.status==='ACTIVE'||x.status==='PENDING')); if(!o) throw new Error('Opportunité introuvable.');
  if(o.created_by!==me.user_id&&!isAdminUser_(me)) throw new Error('Action non autorisée.'); updateRow_('Opportunities',o._row,{status:'CLOSED'}); return {ok:true};
}
function reviewOpportunity(id,approve) {
  const a=admin_(), o=rows_('Opportunities').find(x=>x.opp_id===String(id||'')&&x.status==='PENDING'); if(!o) throw new Error('Opportunité introuvable ou déjà traitée.');
  updateRow_('Opportunities',o._row,{status:approve===true?'ACTIVE':'REJECTED'});
  notify_(o.created_by,'ADMIN',approve===true?'✅ Opportunité publiée':'Opportunité refusée',String(o.title).slice(0,80)); audit_(a,approve===true?'APPROVE_OPPORTUNITY':'REJECT_OPPORTUNITY','Opportunities',o.opp_id); return {ok:true};
}
// ───────── Appareils connectés, export des données, suppression du compte, journal ─────────
function getMySessions() {
  const u=activeUser_(), k=currentKeyHash_(), email=String(u.google_email).toLowerCase();
  return rows_('AuthSessions').filter(x=>String(x.google_email).toLowerCase()===email&&x.status==='ACTIVE'&&new Date(x.expires_at).getTime()>Date.now()).map(x=>({id:x.session_id,verifiedAt:x.verified_at,method:x.method||'CODE',device:x.device||'',current:x.session_key_hash===k})).reverse();
}
function revokeSession(sessionId) {
  const u=activeUser_(), email=String(u.google_email).toLowerCase(), x=rows_('AuthSessions').find(r=>r.session_id===String(sessionId||'')&&String(r.google_email).toLowerCase()===email&&r.status==='ACTIVE');
  if(x) updateRow_('AuthSessions',x._row,{status:'REVOKED'}); return {ok:true};
}
function labelSession(label) {
  activeUser_(); const k=currentKeyHash_(), x=rows_('AuthSessions').find(r=>r.session_key_hash===k&&r.status==='ACTIVE');
  if(x&&!x.device) updateRow_('AuthSessions',x._row,{device:String(label||'').slice(0,80)}); return {ok:true};
}
function exportMyData() {
  const u=activeUser_(), prof=getMyProfile(); delete prof.hasPassword;
  return {exportedAt:now_(),profile:prof,groups:rows_('Memberships').filter(m=>m.user_id===u.user_id&&m.group_id&&m.status==='ACTIVE').map(m=>(groupById_(m.group_id)||{}).name).filter(Boolean),
    messages:messages_().filter(p=>p.author_user_id===u.user_id&&p.status!=='DELETED'&&p.status!=='REMOVED').map(p=>({text:p.body,at:p.created_at,where:p.conversation_id?'discussion privée':((groupById_(p.group_id)||{}).name||'groupe')}))};
}
function deleteMyAccount(password) {
  const u=activeUser_(); if(String(u.google_email).toLowerCase()===adminEmail_()) throw new Error('Le propriétaire de l’application ne peut pas supprimer son compte.');
  if(!u.password_hash||!checkPw_(password,u.password_hash)) throw new Error('Mot de passe incorrect.');
  return lock_(()=>{
    const email=String(u.google_email).toLowerCase();
    rows_('AuthSessions').filter(x=>String(x.google_email).toLowerCase()===email&&x.status==='ACTIVE').forEach(x=>updateRow_('AuthSessions',x._row,{status:'REVOKED'}));
    rows_('Memberships').filter(m=>m.user_id===u.user_id&&m.status==='ACTIVE').forEach(m=>updateRow_('Memberships',m._row,{status:'LEFT'}));
    messages_().filter(p=>p.author_user_id===u.user_id&&(p.status==='ACTIVE'||p.status==='PENDING_REVIEW')).forEach(p=>{updateRow_('Posts',p._row,{status:'DELETED'});trashPostAttachments_(p.post_id);});
    updateRow_('Users',u._row,{status:'DELETED',google_email:'deleted-'+u.user_id+'@deleted.invalid',display_name:'Ancien membre',first_name:'',last_name:'',whatsapp_phone:'',whatsapp_opt_in_at:'',avatar_data:'',bio:'',discoverable:false,password_hash:'',country:'',region:'',city:'',birth_date:'',gender:''});
    audit_(u,'DELETE_ACCOUNT','Users',u.user_id); return {ok:true};
  });
}
function getAuditLog() {
  admin_(); return rows_('AuditLog').slice(-100).reverse().map(e=>{const u=userById_(e.actor_user_id);return {id:e.event_id,actor:u?u.display_name:'—',action:e.action,target:e.target_type,at:e.created_at};});
}

// ═════════ Réglages du site, page publique, impact ═════════
var SET_=null;
function getSetting_(k) { if(!SET_){ SET_={}; try{ rows_('Settings').forEach(r=>{SET_[r.setting_key]=String(r.value||'');}); }catch(e){} } return SET_[k]||''; }
function setSetting_(k,v) {
  const r=rows_('Settings').find(x=>x.setting_key===k);
  if(r) updateRow_('Settings',r._row,{value:v,updated_at:now_()}); else append_('Settings',{setting_key:k,value:v,updated_at:now_()}); SET_=null;
}
function parseImpact_(text) {
  return String(text||'').split('\n').map(l=>l.split('|').map(x=>x.trim())).filter(p=>p[0]&&isFinite(Number(p[1]))&&p[1]!=='').slice(0,12).map(p=>({label:p[0].slice(0,60),value:Number(p[1]),unit:(p[2]||'').slice(0,20)}));
}
function getSiteSettings() { admin_(); return {mission:getSetting_('public_mission'),contact:getSetting_('public_contact'),impact:getSetting_('impact_metrics'),blockedWords:getSetting_('blocked_words')}; }
function saveSiteSettings(o) {
  const a=admin_(), d=o||{}, mission=String(d.mission||'').trim().slice(0,1000), contact=String(d.contact||'').trim().slice(0,200), impact=String(d.impact||'').trim().slice(0,2000), words=String(d.blockedWords||'').trim().slice(0,1000);
  checkText_(mission+' '+contact);
  setSetting_('public_mission',mission); setSetting_('public_contact',contact); setSetting_('impact_metrics',impact); setSetting_('blocked_words',words);
  audit_(a,'SAVE_SETTINGS','Settings','site'); return {ok:true,metrics:parseImpact_(impact).length};
}
/** Page publique : aucune session requise, uniquement des informations volontairement publiques. */
function getPublicInfo() {
  return {name:'Global Bipoca AI Alliances',mission:getSetting_('public_mission'),contact:getSetting_('public_contact'),
    news:rows_('Announcements').filter(a=>a.status==='ACTIVE'&&isTrue_(a.public)).slice(-3).reverse().map(a=>({title:a.title,body:a.body,createdAt:a.created_at})),
    metrics:parseImpact_(getSetting_('impact_metrics')),members:rows_('Users').filter(u=>u.status==='ACTIVE').length,groups:rows_('Groups').filter(g=>g.status==='ACTIVE').length};
}
function getImpact() {
  activeUser_(); const users=rows_('Users').filter(u=>u.status==='ACTIVE'), reg={}, months={};
  users.forEach(u=>{ const k=normPlace_(u.region)||'?'; if(k!=='?'){ reg[k]=reg[k]||{name:u.region,count:0}; reg[k].count++; } const m=String(u.joined_at||'').slice(0,7); if(m) months[m]=(months[m]||0)+1; });
  const growth=[]; const now=new Date(); for(let i=5;i>=0;i--){ const d=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-i,1)), k=d.toISOString().slice(0,7); growth.push({month:k,count:months[k]||0}); }
  return {metrics:parseImpact_(getSetting_('impact_metrics')),totals:{members:users.length,groups:rows_('Groups').filter(g=>g.status==='ACTIVE').length,posts:messages_().filter(p=>p.status==='ACTIVE').length,events:rows_('Events').filter(e=>e.status==='ACTIVE').length,hours:Math.round(rows_('VolunteerHours').filter(h=>h.status==='APPROVED').reduce((t,h)=>t+(Number(h.hours)||0),0)*10)/10},
    byRegion:Object.keys(reg).map(k=>reg[k]).sort((a,b)=>b.count-a.count).slice(0,8),growth};
}
// ═════════ Événements avec inscription et rappels ═════════
function createEvent(f) {
  const user=activeUser_(), d=f||{}, gid=String(d.groupId||''), title=String(d.title||'').trim().slice(0,120), desc=String(d.description||'').trim().slice(0,1000), loc=String(d.location||'').trim().slice(0,120);
  if(gid){ if(!groupById_(gid)) throw new Error('Groupe introuvable.'); if(!isAdminUser_(user)&&!isMember_(user.user_id,gid)) throw new Error('Vous devez être membre du groupe.'); }
  else if(!isAdminUser_(user)) throw new Error('Seul un administrateur peut créer un événement ouvert à tous.');
  if(title.length<3) throw new Error('Donnez un titre d’au moins 3 caractères.');
  const st=new Date(d.startsAt); if(isNaN(st.getTime())||st.getTime()<Date.now()) throw new Error('Choisissez une date et une heure à venir.');
  const cap=Math.max(0,Math.min(1000,Math.floor(Number(d.capacity)||0))); checkText_(title+' '+desc+' '+loc);
  const eid=id_(); append_('Events',{event_id:eid,group_id:gid,title,description:desc,location:loc,starts_at:st.toISOString(),capacity:cap,created_by:user.user_id,created_at:now_(),status:'ACTIVE',reminded:false});
  if(gid) rows_('Memberships').filter(m=>m.group_id===gid&&m.status==='ACTIVE'&&m.user_id!==user.user_id&&!isTrue_(m.muted)).forEach(m=>notify_(m.user_id,'EVENT','📅 '+title,(groupById_(gid)||{}).name||''));
  audit_(user,'CREATE_EVENT','Events',eid); return {ok:true,id:eid};
}
function eventVisible_(user,e) { return !e.group_id||isAdminUser_(user)||isMember_(user.user_id,e.group_id); }
function getEvents() {
  const user=activeUser_(), rs=rows_('EventRsvps').filter(r=>r.status==='GOING'), admin=isAdminUser_(user);
  return rows_('Events').filter(e=>e.status==='ACTIVE'&&new Date(e.starts_at).getTime()>Date.now()-7200000&&eventVisible_(user,e)).map(e=>{
    const going=rs.filter(r=>r.event_id===e.event_id), g=e.group_id?groupById_(e.group_id):null, u=userById_(e.created_by), cap=Number(e.capacity||0);
    return {id:e.event_id,title:e.title,description:e.description||'',location:e.location||'',startsAt:e.starts_at,groupName:g?g.name:'',count:going.length,capacity:cap,going:going.some(r=>r.user_id===user.user_id),full:cap>0&&going.length>=cap,canEdit:e.created_by===user.user_id||admin,by:u?u.display_name:'Membre'};
  }).sort((a,b)=>String(a.startsAt).localeCompare(String(b.startsAt)));
}
function rsvpEvent(eventId,going) {
  const user=activeUser_(), e=rows_('Events').find(x=>x.event_id===String(eventId||'')&&x.status==='ACTIVE'); if(!e||!eventVisible_(user,e)) throw new Error('Événement introuvable.');
  return lock_(()=>{
    const all=rows_('EventRsvps').filter(r=>r.event_id===e.event_id), mine=all.find(r=>r.user_id===user.user_id), cnt=all.filter(r=>r.status==='GOING').length, cap=Number(e.capacity||0);
    if(going===true){ if(mine&&mine.status==='GOING') return {ok:true}; if(cap>0&&cnt>=cap) throw new Error('Cet événement est complet.');
      if(mine) updateRow_('EventRsvps',mine._row,{status:'GOING',created_at:now_()}); else append_('EventRsvps',{rsvp_id:id_(),event_id:e.event_id,user_id:user.user_id,created_at:now_(),status:'GOING'}); }
    else if(mine) updateRow_('EventRsvps',mine._row,{status:'CANCELLED'});
    return {ok:true};
  });
}
function cancelEvent(eventId) {
  const user=activeUser_(), e=rows_('Events').find(x=>x.event_id===String(eventId||'')&&x.status==='ACTIVE'); if(!e) throw new Error('Événement introuvable.');
  if(e.created_by!==user.user_id&&!isAdminUser_(user)) throw new Error('Seul l’organisateur ou un administrateur peut annuler.');
  updateRow_('Events',e._row,{status:'CANCELLED'}); rows_('EventRsvps').filter(r=>r.event_id===e.event_id&&r.status==='GOING'&&r.user_id!==user.user_id).forEach(r=>notify_(r.user_id,'EVENT','❌ Événement annulé',e.title)); return {ok:true};
}
function getEventAttendees(eventId) {
  const user=activeUser_(), e=rows_('Events').find(x=>x.event_id===String(eventId||'')); if(!e) throw new Error('Événement introuvable.');
  if(e.created_by!==user.user_id&&!isAdminUser_(user)) throw new Error('Réservé à l’organisateur et aux administrateurs.');
  return rows_('EventRsvps').filter(r=>r.event_id===e.event_id&&r.status==='GOING').map(r=>{const u=userById_(r.user_id);return {id:r.user_id,name:u?u.display_name:'Membre'};});
}
/** À lancer chaque jour par un déclencheur (voir installTriggers) : rappel la veille aux inscrits. */
function sendEventReminders() {
  const guard=LockService.getUserLock();if(!guard.tryLock(1000))return 0;
  try{
    const now=Date.now(),events=rows_('Events').filter(e=>e.status==='ACTIVE'&&new Date(e.starts_at).getTime()>now&&new Date(e.starts_at).getTime()<now+30*3600000);
    const deliveries=rows_('EventReminderDelivery'),rsvps=rows_('EventRsvps').filter(r=>r.status==='GOING');
    let sent=0,processed=0,quota=0;
    try{quota=MailApp.getRemainingDailyQuota();}catch(err){console.error(String(err));}
    for(const e of events){
      const prior=deliveries.filter(d=>d.event_id===e.event_id);
      if(isTrue_(e.reminded)&&!prior.length)continue; // ancien rappel déjà traité
      for(const r of rsvps.filter(r=>r.event_id===e.event_id)){
        if(processed>=25)return sent;
        const u=userById_(r.user_id);if(!u||u.status!=='ACTIVE')continue;
        let d=prior.find(x=>x.user_id===u.user_id);
        if(d&&isTrue_(d.notification_sent)&&isTrue_(d.email_sent))continue;
        if(d&&isTrue_(d.notification_sent)&&!quota)continue;
        processed++;
        let notified=!!d&&isTrue_(d.notification_sent),emailed=!!d&&isTrue_(d.email_sent);
        if(!notified)try{notify_(u.user_id,'EVENT','⏰ Rappel : '+e.title,e.location||'');notified=true;}catch(err){console.error(String(err));}
        if(!emailed)try{
          if(quota>0){
            MailApp.sendEmail({to:String(u.google_email),subject:'Rappel BIPOCA : '+e.title,body:'Bonjour '+(u.first_name||u.display_name)+',\n\nRappel : « '+e.title+' » a lieu le '+isoDate_(e.starts_at).replace('T',' ').slice(0,16)+' (UTC)'+(e.location?' — '+e.location:'')+'.'});
            emailed=true;sent++;quota--;
          }
        }catch(err){console.error(String(err));}
        const changes={notification_sent:notified,email_sent:emailed,updated_at:now_()};
        if(d)updateRow_('EventReminderDelivery',d._row,changes);
        else {append_('EventReminderDelivery',Object.assign({delivery_id:id_(),event_id:e.event_id,user_id:u.user_id},changes));d={user_id:u.user_id,notification_sent:notified,email_sent:emailed};prior.push(d);}
      }
    }
    return sent;
  }finally{guard.releaseLock();}
}
// ═════════ Badges, niveaux et classement ═════════
const LEVELS_=[[0,'Nouveau'],[20,'Actif'],[60,'Engagé'],[150,'Leader'],[300,'Ambassadeur']];
function activityStats_() {
  const st={posts:{},polls:{},events:{},rsvps:{},hours:{}}, inc=(m,k,n)=>{m[k]=(m[k]||0)+(n||1);};
  messages_().filter(p=>p.status==='ACTIVE'||p.status==='PENDING_REVIEW').forEach(p=>inc(st.posts,p.author_user_id));
  rows_('Polls').forEach(p=>inc(st.polls,p.created_by)); rows_('Events').filter(e=>e.status!=='REMOVED').forEach(e=>inc(st.events,e.created_by)); rows_('Meetings').forEach(m=>inc(st.events,m.created_by));
  rows_('EventRsvps').filter(r=>r.status==='GOING').forEach(r=>inc(st.rsvps,r.user_id)); rows_('VolunteerHours').filter(h=>h.status==='APPROVED').forEach(h=>inc(st.hours,h.user_id,Number(h.hours)||0));
  return st;
}
function badgesFor_(u,st) {
  const days=Math.floor((Date.now()-new Date(u.joined_at).getTime())/86400000), posts=st.posts[u.user_id]||0, polls=st.polls[u.user_id]||0, ev=st.events[u.user_id]||0, rs=st.rsvps[u.user_id]||0, hrs=st.hours[u.user_id]||0, complete=!!(u.country&&u.region&&u.city&&u.first_name&&u.birth_date);
  const badges=[['first','💬','Premier message',posts>=1],['talker','🗣️','Voix de la communauté (50 messages)',posts>=50],['complete','✅','Profil complet',complete],['poll','📊','Sondeur',polls>=1],['organizer','📅','Organisateur',ev>=1],['joiner','🤝','Participant assidu (3 événements)',rs>=3],['volunteer','🌱','Bénévole actif (10 h)',hrs>=10],['hero','🏅','Héros bénévole (50 h)',hrs>=50],['veteran','⏳','Ancien (90 jours)',days>=90]].map(b=>({key:b[0],icon:b[1],label:b[2],earned:b[3]}));
  return {badges,hours:Math.round(hrs*10)/10,points:Math.min(posts,200)+polls*3+ev*5+rs*2+Math.round(hrs*2)+(complete?10:0)+Math.min(30,Math.floor(days/10))};
}
function levelOf_(pts) { let i=0; LEVELS_.forEach((l,k)=>{ if(pts>=l[0]) i=k; }); const n=LEVELS_[i+1]; return {level:i+1,levelName:LEVELS_[i][1],next:n?n[0]:null,nextName:n?n[1]:''}; }
function getBadges() { const u=activeUser_(), r=badgesFor_(u,activityStats_()); return Object.assign(r,levelOf_(r.points)); }
function getLeaderboard(scope) {
  const me=activeUser_(), sc=['region','country','all'].indexOf(scope)>=0?scope:'region';
  if(sc!=='all'&&(!me.country||(sc==='region'&&!me.region))) throw new Error('Complétez d’abord votre pays et votre région dans votre profil.');
  const st=activityStats_(), mc=normCountry_(me.country), mr=normPlace_(me.region);
  return rows_('Users').filter(u=>u.status==='ACTIVE'&&(u.user_id===me.user_id||isTrue_(u.discoverable))&&(sc==='all'||normCountry_(u.country)===mc)&&(sc!=='region'||normPlace_(u.region)===mr))
    .map(u=>{const b=badgesFor_(u,st);return {id:u.user_id,name:u.display_name,city:u.city||'',points:b.points,levelName:levelOf_(b.points).levelName,me:u.user_id===me.user_id};}).sort((a,b)=>b.points-a.points).slice(0,10);
}
// ═════════ Messages épinglés, favoris, recherche globale, mentions, traduction ═════════
function visSets_(u) {
  const admin=isAdminUser_(u); return {admin,groups:new Set(rows_('Memberships').filter(m=>m.user_id===u.user_id&&m.group_id&&m.status==='ACTIVE').map(m=>m.group_id)),
    convs:new Map(rows_('Conversations').filter(c=>c.status==='ACTIVE'&&JSON.parse(c.participant_ids_json||'[]').includes(u.user_id)).map(c=>[c.conversation_id,c]))};
}
function canSee_(vs,p) { return p.group_id?(vs.admin||vs.groups.has(p.group_id)):vs.convs.has(p.conversation_id); }
function brief_(u,vs,users,groups) {
  return p=>{ const a=users.get(p.author_user_id); let where='';
    if(p.group_id) where=(groups.get(p.group_id)||{}).name||'Groupe'; else { const c=vs.convs.get(p.conversation_id), ids=JSON.parse((c&&c.participant_ids_json)||'[]'); where=ids.length===1?'Mes notes':'Discussion avec '+((users.get(ids.find(x=>x!==u.user_id))||{}).display_name||'un membre'); }
    return {id:p.post_id,body:String(p.body||'').slice(0,160),author:a?a.display_name:'Membre',createdAt:p.created_at,where,groupId:p.group_id||'',convId:p.conversation_id||''}; };
}
function pinPost(postId,pinned) {
  const a=admin_(), p=messages_().find(x=>x.post_id===String(postId||'')&&x.status==='ACTIVE'&&x.group_id); if(!p) throw new Error('Message de groupe introuvable.');
  if(pinned===true&&messages_().filter(x=>x.group_id===p.group_id&&x.status==='ACTIVE'&&isTrue_(x.pinned)).length>=3) throw new Error('3 messages épinglés au maximum par groupe.');
  updateRow_('Posts',p._row,{pinned:pinned===true}); audit_(a,pinned===true?'PIN_POST':'UNPIN_POST','Posts',p.post_id); return {ok:true};
}
function toggleFavorite(postId) {
  const u=activeUser_(), p=messages_().find(x=>x.post_id===String(postId||'')&&x.status==='ACTIVE'); if(!p||!canSee_(visSets_(u),p)) throw new Error('Message inaccessible.');
  const f=rows_('Favorites').find(x=>x.user_id===u.user_id&&x.post_id===p.post_id);
  if(f){ table_('Favorites').sheet.deleteRow(f._row); return {ok:true,fav:false}; }
  append_('Favorites',{fav_id:id_(),user_id:u.user_id,post_id:p.post_id,created_at:now_()}); return {ok:true,fav:true};
}
function ctxMaps_() { return {users:new Map(rows_('Users').map(x=>[x.user_id,x])),groups:new Map(rows_('Groups').map(x=>[x.group_id,x]))}; }
function getFavorites() {
  const u=activeUser_(), vs=visSets_(u), m=ctxMaps_(), mk=brief_(u,vs,m.users,m.groups), posts=new Map(messages_().map(p=>[p.post_id,p]));
  return rows_('Favorites').filter(f=>f.user_id===u.user_id).reverse().map(f=>posts.get(f.post_id)).filter(p=>p&&p.status==='ACTIVE'&&canSee_(vs,p)).map(mk);
}
function searchAll(query) {
  const u=activeUser_(), q=normPlace_(query).trim(); if(q.length<2) throw new Error('Saisissez au moins 2 caractères.');
  const vs=visSets_(u), m=ctxMaps_(), mk=brief_(u,vs,m.users,m.groups);
  return messages_().filter(p=>p.status==='ACTIVE'&&p.body&&canSee_(vs,p)&&normPlace_(p.body).indexOf(q)>=0).slice(-200).reverse().slice(0,30).map(mk);
}
function notifyMentions_(author,body,groupId,conversation) {
  const toks=(String(body).match(/@([\p{L}][\p{L}\p{N}_-]{1,30})/gu)||[]).map(t=>normPlace_(t.slice(1))); if(!toks.length) return;
  const ids=groupId?rows_('Memberships').filter(m=>m.group_id===groupId&&m.status==='ACTIVE').map(m=>m.user_id):JSON.parse((conversation&&conversation.participant_ids_json)||'[]');
  const users=new Map(rows_('Users').map(x=>[x.user_id,x])); let n=0;
  ids.forEach(id=>{ if(id===author.user_id||n>=10) return; const u=users.get(id); if(!u||u.status!=='ACTIVE') return;
    const names=[normPlace_(u.first_name||String(u.display_name).split(' ')[0]),normPlace_(u.last_name||''),normPlace_(String(u.display_name).replace(/\s+/g,''))];
    if(toks.some(t=>t&&names.indexOf(t)>=0)){ notify_(id,'MENTION','🔔 '+author.display_name+' vous a mentionné',String(body).slice(0,100)); n++; } });
}
function translateText(text,lang) {
  activeUser_(); const t=String(text||'').trim().slice(0,2000), langs={fr:'français',en:'anglais',sw:'swahili',ln:'lingala'};
  if(!t||!langs[lang]) throw new Error('Texte ou langue invalide.');
  const r=communityAI('translate','Traduis uniquement ce texte en '+langs[lang]+':\n'+t,'',''); return {text:r.text,lang};
}
// ═════════ Bénévolat : heures et attestations PDF vérifiables ═════════
function validHoursInput_(date,hours,activity,maxDays) {
  const d=String(date||''); if(!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('Indiquez la date.'); const t=new Date(d+'T12:00:00Z').getTime();
  if(isNaN(t)||t>Date.now()+43200000) throw new Error('La date ne peut pas être dans le futur.'); if(t<Date.now()-maxDays*86400000) throw new Error('Date trop ancienne (maximum '+maxDays+' jours).');
  const h=Number(hours); if(!(h>=0.5&&h<=12)||(h*2)%1!==0) throw new Error('Indiquez entre 0,5 et 12 heures, par pas de 0,5.');
  const a=String(activity||'').trim().slice(0,120); if(a.length<3) throw new Error('Décrivez l’activité (3 caractères minimum).'); checkText_(a); return {d,h,a};
}
function logHours(date,hours,activity) {
  const u=activeUser_(), v=validHoursInput_(date,hours,activity,90), admin=isAdminUser_(u), st=admin?'APPROVED':'PENDING';
  append_('VolunteerHours',{hours_id:id_(),user_id:u.user_id,date:v.d,hours:v.h,activity:v.a,recorded_by:u.user_id,created_at:now_(),status:st}); return {ok:true,status:st};
}
function adminLogHours(userId,date,hours,activity) {
  const a=admin_(), t=userById_(String(userId||'')); if(!t||t.status!=='ACTIVE') throw new Error('Membre introuvable.'); const v=validHoursInput_(date,hours,activity,400);
  append_('VolunteerHours',{hours_id:id_(),user_id:t.user_id,date:v.d,hours:v.h,activity:v.a,recorded_by:a.user_id,created_at:now_(),status:'APPROVED'}); notify_(t.user_id,'ADMIN','🌱 '+v.h+' h de bénévolat enregistrées',v.a); return {ok:true};
}
function getMyHours() {
  const u=activeUser_(), mine=rows_('VolunteerHours').filter(h=>h.user_id===u.user_id);
  return {total:Math.round(mine.filter(h=>h.status==='APPROVED').reduce((t,h)=>t+Number(h.hours||0),0)*10)/10,pending:mine.filter(h=>h.status==='PENDING').length,items:mine.slice(-30).reverse().map(h=>({id:h.hours_id,date:String(h.date),hours:Number(h.hours),activity:h.activity,status:h.status}))};
}
function reviewHours(id,approve) {
  const a=admin_(), h=rows_('VolunteerHours').find(x=>x.hours_id===String(id||'')&&x.status==='PENDING'); if(!h) throw new Error('Déclaration introuvable ou déjà traitée.');
  updateRow_('VolunteerHours',h._row,{status:approve===true?'APPROVED':'REJECTED'}); notify_(h.user_id,'ADMIN',approve===true?'✅ Heures validées':'Heures refusées',h.hours+' h — '+h.activity); audit_(a,approve===true?'APPROVE_HOURS':'REJECT_HOURS','VolunteerHours',h.hours_id); return {ok:true};
}
function escHtml_(v) { return String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function generateCertificate() {
  const u=activeUser_(), mine=rows_('VolunteerHours').filter(h=>h.user_id===u.user_id&&h.status==='APPROVED'); if(!mine.length) throw new Error('Aucune heure validée pour le moment.');
  const total=Math.round(mine.reduce((t,h)=>t+Number(h.hours||0),0)*10)/10, dates=mine.map(h=>String(h.date)).sort(), by={};
  mine.forEach(h=>{by[h.activity]=(by[h.activity]||0)+Number(h.hours||0);});
  const issued=now_(), pep=PropertiesService.getScriptProperties().getProperty('AUTH_HASH_SECRET')||'', code='BIP-'+sha256_(u.user_id+'|'+total+'|'+issued.slice(0,10)+'|'+pep).slice(0,10).toUpperCase();
  if(!rows_('Certificates').some(c=>c.code===code)) append_('Certificates',{cert_id:id_(),user_id:u.user_id,code,hours:total,issued_at:issued});
  const rows=Object.keys(by).sort((a,b)=>by[b]-by[a]).slice(0,8).map(k=>'<tr><td>'+escHtml_(k)+'</td><td style="text-align:right">'+by[k]+' h</td></tr>').join('');
  const html='<html><body style="font-family:Arial,sans-serif;padding:40px;color:#0f2a30"><div style="border:6px double #0a7c82;padding:36px;text-align:center"><h1 style="color:#0a7c82;margin:0">Global Bipoca AI Alliances</h1><h2>Attestation de bénévolat</h2><p>Nous attestons que</p><h1>'+escHtml_(u.display_name)+'</h1><p>a effectué <b>'+total+' heures</b> de bénévolat<br>du '+escHtml_(dates[0])+' au '+escHtml_(dates[dates.length-1])+'.</p><table style="margin:20px auto;width:80%;text-align:left;border-collapse:collapse">'+rows+'</table><p>Délivrée le '+escHtml_(issued.slice(0,10))+'</p><p style="font-size:13px;color:#5d7479">Code de vérification : <b>'+code+'</b><br>Vérifiable sur la page publique de l’application.</p></div></body></html>';
  const pdf=Utilities.newBlob(html,'text/html','attestation.html').getAs('application/pdf');
  audit_(u,'CERTIFICATE','Certificates',code); return {fileName:'attestation-benevolat-'+code+'.pdf',mimeType:'application/pdf',base64:Utilities.base64Encode(pdf.getBytes()),code,hours:total};
}
function verifyCertificate(code) {
  const c=rows_('Certificates').find(x=>String(x.code)===String(code||'').trim().toUpperCase()); if(!c) return {valid:false};
  const u=userById_(c.user_id); return {valid:true,name:u?(u.first_name||u.display_name)+' '+String(u.last_name||'').slice(0,1)+'.':'—',hours:Number(c.hours),issuedAt:String(c.issued_at).slice(0,10)};
}
// ═════════ Bibliothèque de ressources ═════════
function addResource(f) {
  const a=admin_(), d=f||{}, title=String(d.title||'').trim().slice(0,120), desc=String(d.description||'').trim().slice(0,300), cat=String(d.category||'Autres').trim().slice(0,40)||'Autres', link=String(d.link||'').trim().slice(0,300);
  if(title.length<3) throw new Error('Donnez un titre d’au moins 3 caractères.'); if(link&&!/^https:\/\//.test(link)) throw new Error('Le lien doit commencer par https://');
  checkText_(title+' '+desc+' '+cat); const file=d.file?normalizeFiles_([d.file])[0]:null; if(!link&&!file) throw new Error('Ajoutez un lien ou un fichier.');
  let fid='', fname='', mime=''; if(file){ const blob=Utilities.newBlob(Utilities.base64Decode(file.base64),file.mimeType,file.name), fl=mediaFolder_().createFile(blob); fl.setSharing(DriveApp.Access.PRIVATE,DriveApp.Permission.NONE); fid=fl.getId(); fname=file.name; mime=file.mimeType; }
  const rid=id_(); append_('Resources',{res_id:rid,title,description:desc,category:cat,link,drive_file_id:fid,file_name:fname,mime_type:mime,created_by:a.user_id,created_at:now_(),status:'ACTIVE'}); audit_(a,'ADD_RESOURCE','Resources',rid); return {ok:true,id:rid};
}
function getResources() {
  activeUser_(); return rows_('Resources').filter(r=>r.status==='ACTIVE').reverse().map(r=>({id:r.res_id,title:r.title,description:r.description||'',category:r.category||'Autres',link:r.link||'',hasFile:!!r.drive_file_id,fileName:r.file_name||'',createdAt:r.created_at}));
}
function getResourceFile(id) {
  activeUser_(); const r=rows_('Resources').find(x=>x.res_id===String(id||'')&&x.status==='ACTIVE'&&x.drive_file_id); if(!r) throw new Error('Fichier introuvable.');
  const bytes=DriveApp.getFileById(r.drive_file_id).getBlob().getBytes(); if(bytes.length>MAX_DOC_BYTES) throw new Error('Fichier trop volumineux.');
  return {name:r.file_name,mimeType:r.mime_type,base64:Utilities.base64Encode(bytes)};
}
function deleteResource(id) {
  const a=admin_(), r=rows_('Resources').find(x=>x.res_id===String(id||'')&&x.status==='ACTIVE'); if(!r) throw new Error('Ressource introuvable.');
  updateRow_('Resources',r._row,{status:'REMOVED'}); if(r.drive_file_id) try{ DriveApp.getFileById(r.drive_file_id).setTrashed(true); }catch(e){} audit_(a,'DELETE_RESOURCE','Resources',r.res_id); return {ok:true};
}
// ═════════ Sauvegardes automatiques et déclencheurs ═════════
function backupFolder_() {
  const P=PropertiesService.getScriptProperties(), fid=P.getProperty('BACKUP_FOLDER'); let f=null; try{ f=fid?DriveApp.getFolderById(fid):null; }catch(e){ f=null; }
  if(!f){ f=DriveApp.createFolder('BIPOCA Sauvegardes (privé)'); P.setProperty('BACKUP_FOLDER',f.getId()); } return f;
}
/** Copie datée de la feuille dans Drive ; garde les 14 dernières. Appelée chaque nuit par un déclencheur. */
function backupSheet() {
  const folder=backupFolder_(), name='BIPOCA-sauvegarde-'+new Date().toISOString().slice(0,10), file=DriveApp.getFileById(spreadsheet_().getId()).makeCopy(name,folder), all=[], it=folder.getFiles();
  while(it.hasNext()){ const f=it.next(); all.push({f,t:f.getDateCreated().getTime()}); } all.sort((a,b)=>b.t-a.t); all.slice(14).forEach(x=>x.f.setTrashed(true));
  return {ok:true,name,kept:Math.min(all.length,14),id:file.getId()};
}
function backupNow() { const a=admin_(), r=backupSheet(); audit_(a,'BACKUP','Drive',r.id); return r; }
function getBackups() {
  admin_(); const out=[], it=backupFolder_().getFiles(); while(it.hasNext()){ const f=it.next(); out.push({name:f.getName(),at:new Date(f.getDateCreated().getTime()).toISOString(),url:f.getUrl()}); }
  return out.sort((a,b)=>b.at.localeCompare(a.at)).slice(0,14);
}
/** À exécuter UNE FOIS depuis l'éditeur Apps Script : sauvegarde à 2 h, rappels d'événements à 8 h. */
function installTriggers() {
  ScriptApp.getProjectTriggers().filter(t=>['backupSheet','sendEventReminders'].includes(t.getHandlerFunction())).forEach(t=>ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('backupSheet').timeBased().everyDays(1).atHour(2).create();
  ScriptApp.newTrigger('sendEventReminders').timeBased().everyHours(1).create();
  return 'Déclencheurs de sauvegarde et de rappel installés.';
}
function alertNewLogin_(email,method,keyHash) {
  const mine=rows_('AuthSessions').filter(x=>String(x.google_email).toLowerCase()===email), others=mine.filter(x=>x.session_key_hash!==keyHash).length, same=mine.filter(x=>x.session_key_hash===keyHash).length;
  if(others>0&&same<=1) try{ MailApp.sendEmail({to:email,subject:'BIPOCA – nouvelle connexion à votre compte',body:'Une connexion à votre compte vient d’avoir lieu depuis un nouvel appareil ('+method+') le '+now_().replace('T',' ').slice(0,19)+' (UTC).\n\nSi c’est bien vous, ignorez ce message. Sinon, changez immédiatement votre mot de passe (Profil > Sécurité) et déconnectez les autres appareils.'}); }catch(e){}
}
// ═════════ Réseautage et mentorat ═════════
function profileExtras_(f) {
  const ex={}, clean=(v,n)=>{ const t=String(v||'').trim().slice(0,n); checkText_(t); return t; };
  if(f.skills!==undefined) ex.skills=clean(f.skills,200); if(f.interests!==undefined) ex.interests=clean(f.interests,200);
  if(f.mentoring!==undefined){ if(['','MENTOR','MENTEE'].indexOf(f.mentoring)<0) throw new Error('Choix de mentorat invalide.'); ex.mentoring=f.mentoring; } return ex;
}
function tokens_(v) { return String(v||'').split(/[,;]+/).map(x=>normPlace_(x)).filter(Boolean); }
function getMatches() {
  const me=activeUser_(); if(!me.mentoring) return {role:'',items:[]};
  const want=me.mentoring==='MENTEE'?'MENTOR':'MENTEE', mine=new Set(tokens_(me.skills).concat(tokens_(me.interests))), mc=normCountry_(me.country), mr=normPlace_(me.region), blocked=blockedIds_(me.user_id);
  return {role:me.mentoring,items:rows_('Users').filter(u=>u.status==='ACTIVE'&&u.user_id!==me.user_id&&u.mentoring===want&&!blocked.has(u.user_id)&&(isTrue_(u.discoverable)||sharesGroup_(me.user_id,u.user_id))).map(u=>{
    const theirs=tokens_(u.skills).concat(tokens_(u.interests)), common=theirs.filter(t=>mine.has(t)); const score=common.length*3+(normPlace_(u.region)===mr&&mr?2:0)+(normCountry_(u.country)===mc&&mc?1:0);
    return {id:u.user_id,name:u.display_name,city:u.city||'',region:u.region||'',skills:String(u.skills||'').slice(0,120),common,score}; }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,10)};
}
// ═════════ Enquêtes et formulaires ═════════
function cleanQuestions_(qs) {
  if(!Array.isArray(qs)||qs.length<1||qs.length>15) throw new Error('Une enquête contient 1 à 15 questions.');
  return qs.map(q=>{ const text=String((q&&q.q)||'').trim().slice(0,200); if(text.length<3) throw new Error('Chaque question doit faire au moins 3 caractères.');
    const type=['text','choice','multi','scale'].indexOf(q.type)>=0?q.type:'text'; let options=[];
    if(type==='choice'||type==='multi'){ options=(q.options||[]).map(o=>String(o||'').trim().slice(0,80)).filter(Boolean); if(options.length<2||options.length>8) throw new Error('Une question à choix propose 2 à 8 options.'); }
    return {q:text,type,options}; });
}
function createSurvey(groupId,title,description,questions,anonymous) {
  const user=activeUser_(), gid=String(groupId||''), g=groupById_(gid); if(!g) throw new Error('Groupe introuvable.');
  if(!isAdminUser_(user)&&!isMember_(user.user_id,gid)) throw new Error('Vous devez être membre du groupe.'); if(g.post_mode==='ADMINS'&&!isAdminUser_(user)) throw new Error('Seuls les administrateurs peuvent publier dans ce groupe.');
  const t=String(title||'').trim().slice(0,120), d=String(description||'').trim().slice(0,300); if(t.length<3) throw new Error('Donnez un titre d’au moins 3 caractères.');
  const qs=cleanQuestions_(questions); checkText_(t+' '+d+' '+qs.map(q=>q.q+' '+q.options.join(' ')).join(' '));
  const sid=id_(); append_('Surveys',{survey_id:sid,group_id:gid,title:t,description:d,questions_json:JSON.stringify(qs),anonymous:anonymous===true,created_by:user.user_id,created_at:now_(),status:'ACTIVE'}); audit_(user,'CREATE_SURVEY','Surveys',sid); return {ok:true,id:sid};
}
function getSurveys(groupId) {
  const user=activeUser_(), gid=String(groupId||''); if(!isAdminUser_(user)&&!isMember_(user.user_id,gid)) throw new Error('Vous devez être membre du groupe.');
  const rs=rows_('SurveyResponses'), users=new Map(rows_('Users').map(x=>[x.user_id,x]));
  return rows_('Surveys').filter(s=>s.group_id===gid&&s.status!=='REMOVED').slice(-10).reverse().map(s=>{ const mine=rs.filter(r=>r.survey_id===s.survey_id);
    return {id:s.survey_id,title:s.title,description:s.description||'',questions:JSON.parse(s.questions_json||'[]'),anonymous:isTrue_(s.anonymous),closed:s.status==='CLOSED',answered:mine.some(r=>r.user_id===user.user_id),count:mine.length,canView:s.created_by===user.user_id||isAdminUser_(user),by:(users.get(s.created_by)||{}).display_name||'Membre'}; });
}
function submitSurvey(surveyId,answers) {
  const user=activeUser_(), s=rows_('Surveys').find(x=>x.survey_id===String(surveyId||'')&&x.status==='ACTIVE'); if(!s) throw new Error('Enquête introuvable ou terminée.');
  if(!isAdminUser_(user)&&!isMember_(user.user_id,s.group_id)) throw new Error('Vous devez être membre du groupe.');
  const qs=JSON.parse(s.questions_json||'[]'); if(!Array.isArray(answers)||answers.length!==qs.length) throw new Error('Répondez à toutes les questions.');
  const clean=qs.map((q,i)=>{ const a=answers[i];
    if(q.type==='text'){ const t=String(a||'').trim().slice(0,500); checkText_(t); return t; }
    if(q.type==='choice'){ const n=int_(a); if(!(Number.isInteger(n)&&n>=0&&n<q.options.length)) throw new Error('Choisissez une réponse à la question '+(i+1)+'.'); return n; }
    if(q.type==='multi'){ const arr=Array.isArray(a)?a.map(int_).filter(n=>Number.isInteger(n)&&n>=0&&n<q.options.length):[]; if(!arr.length) throw new Error('Choisissez au moins une réponse à la question '+(i+1)+'.'); return Array.from(new Set(arr)).sort(); }
    const n=int_(a); if(!(Number.isInteger(n)&&n>=1&&n<=5)) throw new Error('Notez la question '+(i+1)+' de 1 à 5.'); return n; });
  return lock_(()=>{ const r=rows_('SurveyResponses').find(x=>x.survey_id===s.survey_id&&x.user_id===user.user_id);
    if(r) updateRow_('SurveyResponses',r._row,{answers_json:JSON.stringify(clean),created_at:now_()}); else append_('SurveyResponses',{resp_id:id_(),survey_id:s.survey_id,user_id:user.user_id,answers_json:JSON.stringify(clean),created_at:now_()}); return {ok:true}; });
}
function getSurveyResults(surveyId) {
  const user=activeUser_(), s=rows_('Surveys').find(x=>x.survey_id===String(surveyId||'')&&x.status!=='REMOVED'); if(!s) throw new Error('Enquête introuvable.');
  if(s.created_by!==user.user_id&&!isAdminUser_(user)) throw new Error('Résultats réservés à l’auteur et aux administrateurs.');
  const qs=JSON.parse(s.questions_json||'[]'), anon=isTrue_(s.anonymous), resp=rows_('SurveyResponses').filter(r=>r.survey_id===s.survey_id), users=new Map(rows_('Users').map(x=>[x.user_id,x]));
  const parsed=resp.map(r=>({by:anon?'':((users.get(r.user_id)||{}).display_name||'Membre'),at:r.created_at,a:JSON.parse(r.answers_json||'[]')}));
  const results=qs.map((q,i)=>{ const col=parsed.map(p=>p.a[i]);
    if(q.type==='text') return {q:q.q,type:q.type,texts:parsed.filter(p=>String(p.a[i]||'').length).map(p=>({by:p.by,text:p.a[i]}))};
    if(q.type==='scale'){ const c=[1,2,3,4,5].map(n=>col.filter(v=>v===n).length), tot=c.reduce((x,y)=>x+y,0); return {q:q.q,type:q.type,counts:c,avg:tot?Math.round(c.reduce((t,v,k)=>t+v*(k+1),0)/tot*10)/10:0}; }
    return {q:q.q,type:q.type,options:q.options,counts:q.options.map((o,k)=>col.filter(v=>q.type==='multi'?(v||[]).indexOf(k)>=0:v===k).length)}; });
  const header=['Date'].concat(anon?[]:['Nom'],qs.map(q=>q.q));
  const rows=parsed.map(p=>[p.at].concat(anon?[]:[p.by],qs.map((q,i)=>{const v=p.a[i]; return q.type==='choice'?q.options[v]:q.type==='multi'?(v||[]).map(k=>q.options[k]).join(' ; '):v;})));
  return {title:s.title,count:parsed.length,anonymous:anon,results,header,rows};
}
function closeSurvey(surveyId) {
  const user=activeUser_(), s=rows_('Surveys').find(x=>x.survey_id===String(surveyId||'')&&x.status==='ACTIVE'); if(!s) throw new Error('Enquête introuvable.');
  if(s.created_by!==user.user_id&&!isAdminUser_(user)) throw new Error('Seul l’auteur ou un administrateur peut terminer l’enquête.'); updateRow_('Surveys',s._row,{status:'CLOSED'}); return {ok:true};
}
// ═════════ Modération : avertissements progressifs ═════════
function activeWarnings_(uid) { const lim=Date.now()-90*86400000; return rows_('Warnings').filter(w=>w.user_id===uid&&w.status==='ACTIVE'&&new Date(w.created_at).getTime()>lim); }
function warnUser(userId,reason) {
  const a=admin_(), t=userById_(String(userId||'')); if(!t||t.status!=='ACTIVE') throw new Error('Membre introuvable ou inactif.'); if(isAdminUser_(t)) throw new Error('On ne peut pas avertir un administrateur.');
  const r=String(reason||'').trim().slice(0,200); if(r.length<3) throw new Error('Indiquez le motif de l’avertissement.');
  append_('Warnings',{warn_id:id_(),user_id:t.user_id,reason:r,created_by:a.user_id,created_at:now_(),status:'ACTIVE'});
  const n=activeWarnings_(t.user_id).length; notify_(t.user_id,'ADMIN','⚠️ Avertissement '+n+'/3',r);
  let suspended=false; if(n>=3){ updateRow_('Users',t._row,{status:'SUSPENDED'}); suspended=true; }
  audit_(a,'WARN_USER','Users',t.user_id,{n,suspended}); return {ok:true,count:n,suspended};
}
function getWarnings(userId) { admin_(); return rows_('Warnings').filter(w=>w.user_id===String(userId||'')).reverse().map(w=>({id:w.warn_id,reason:w.reason,at:w.created_at,status:w.status})); }
function clearWarnings(userId) { const a=admin_(); rows_('Warnings').filter(w=>w.user_id===String(userId||'')&&w.status==='ACTIVE').forEach(w=>updateRow_('Warnings',w._row,{status:'CLEARED'})); audit_(a,'CLEAR_WARNINGS','Users',userId); return {ok:true}; }

// Fonctions complémentaires de la communauté.
function extraSchema_() {
  return {
    CommunityTasks:['task_id','owner_id','group_id','assignee_id','title','description','due_at','status','created_at'],
    CommunityStatuses:['status_id','user_id','body','file_id','mime_type','expires_at','created_at','state'],
    ScheduledPosts:['schedule_id','user_id','group_id','conversation_id','body','send_at','state','created_at'],
    TypingSignals:['signal_id','user_id','conversation_id','updated_at'],
    AnnouncementReads:['read_id','announcement_id','user_id','read_at'],
    EventReminderDelivery:['delivery_id','event_id','user_id','notification_sent','email_sent','updated_at']
  };
}
function extraActions_() {
  return {communityHome,communityTasks,saveCommunityTask,updateCommunityTask,editCommunityTask,communityStatuses,saveCommunityStatus,communitySummary,communityAI,communityMediaSearch,
    communityStatusFile,removeCommunityStatus,scheduleCommunityPost,communityScheduled,cancelCommunityPost,
    communityTyping,communityReaders,ackCommunityAnnouncement,communityDocuments};
}
function communityMediaSearch(query) {
  const u=activeUser_(), q=String(query||'').trim().toLowerCase().slice(0,100), visible=visSets_(u);
  if(q.length<2) return [];
  const posts=new Set(messages_().filter(p=>p.status==='ACTIVE'&&(p.group_id?visible.groups.has(p.group_id):visible.convs.has(p.conversation_id))).map(p=>p.post_id));
  return rows_('Attachments').filter(a=>a.status==='ACTIVE'&&posts.has(a.post_id)&&(String(a.file_name)+' '+String(a.mime_type)).toLowerCase().includes(q)).slice(-50).reverse().map(a=>({id:a.attachment_id,name:a.file_name,mimeType:a.mime_type}));
}
function communityAI(kind,text,groupId,conversationId) {
  activeUser_(); const key=prop_('GEMINI_API_KEY');
  if(!key) throw new Error('IA externe non configurée. Le résumé local et les modèles restent disponibles.');
  let input=String(text||'').slice(0,8000);
  if(kind==='summary') {
    const posts=groupId?getGroupFeed(String(groupId)):getDirectMessages(String(conversationId||''));
    input=posts.filter(p=>!p.deleted&&p.body).slice(-50).map(p=>p.authorName+': '+p.body).join('\n').slice(-8000);
  }
  if(!input) throw new Error('Ajoutez du texte.');
  const prompts={summary:'Résume les échanges, décisions et actions en cours.',report:'Rédige un compte rendu structuré avec décisions et actions.',agenda:'Prépare un ordre du jour structuré.',draft:'Rédige un brouillon clair à partir des notes.',assistant:'Réponds à la question de manière utile et précise.',translate:'Effectue uniquement la traduction demandée.'};
  if(!prompts[kind]) throw new Error('Type de document invalide.');
  const response=UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(prop_('GEMINI_MODEL')||'gemini-flash-latest')+':generateContent',{
    method:'post',contentType:'application/json',headers:{'x-goog-api-key':key},muteHttpExceptions:true,
    payload:JSON.stringify({contents:[{role:'user',parts:[{text:prompts[kind]+' Réponds dans la langue du texte.\n\n'+input}]}],generationConfig:{maxOutputTokens:700}})
  });
  if(response.getResponseCode()!==200) throw new Error('Service IA indisponible ou quota atteint.');
  const data=JSON.parse(response.getContentText()), result=((((data.candidates||[])[0]||{}).content||{}).parts||[]).map(p=>p.text||'').join('').trim();
  if(!result) throw new Error('Réponse IA vide.'); return {text:result};
}
function communitySummary(groupId,conversationId) {
  const list=groupId?getGroupFeed(String(groupId)):getDirectMessages(String(conversationId||''));
  const lines=list.filter(p=>!p.deleted&&p.body).slice(-50).map(p=>String(p.body).trim()).filter(Boolean);
  if(!lines.length) return {text:'Aucun message texte à résumer.'};
  // Résumé local par extraits récents, disponible sans service externe.
  return {text:lines.slice(-12).map(s=>'• '+s.slice(0,240)).join('\n')};
}
function communityHome() {
  const u=activeUser_(), tasks=communityTasks(), events=getEvents();
  return {tasks:tasks.filter(t=>t.assignee===u.user_id&&t.status!=='DONE'),events:events.slice(0,8),scheduled:rows_('ScheduledPosts').filter(x=>x.user_id===u.user_id&&x.state==='WAITING').length};
}
function communityTasks() {
  const u=activeUser_();
  return rows_('CommunityTasks').filter(t=>t.group_id?isMember_(u.user_id,t.group_id):t.owner_id===u.user_id).map(t=>({id:t.task_id,title:t.title,description:t.description||'',groupId:t.group_id||'',assignee:t.assignee_id,dueAt:t.due_at||'',status:t.status,canEdit:t.owner_id===u.user_id||t.assignee_id===u.user_id,canEditDetails:t.owner_id===u.user_id}));
}
function saveCommunityTask(f) {
  const u=activeUser_(), d=f||{}, gid=String(d.groupId||''), assignee=String(d.assignee||u.user_id), title=String(d.title||'').trim().slice(0,120);
  if(!title) throw new Error('Indiquez un titre.');
  if(gid?(!isMember_(u.user_id,gid)||!isMember_(assignee,gid)):assignee!==u.user_id) throw new Error('Responsable ou groupe invalide.');
  const due=d.dueAt?new Date(d.dueAt):null; if(due&&isNaN(due.getTime())) throw new Error('Date invalide.');
  append_('CommunityTasks',{task_id:id_(),owner_id:u.user_id,group_id:gid,assignee_id:assignee,title,description:String(d.description||'').slice(0,1000),due_at:due?due.toISOString():'',status:'OPEN',created_at:now_()});
  return {ok:true};
}
function updateCommunityTask(id,done) {
  const u=activeUser_(), t=rows_('CommunityTasks').find(x=>x.task_id===String(id));
  if(!t||(t.group_id&&!isMember_(u.user_id,t.group_id))||(t.owner_id!==u.user_id&&t.assignee_id!==u.user_id)) throw new Error('Tâche inaccessible.');
  updateRow_('CommunityTasks',t._row,{status:done===true?'DONE':'OPEN'}); return {ok:true};
}
function editCommunityTask(id,form) {
  const u=activeUser_(), t=rows_('CommunityTasks').find(x=>x.task_id===String(id));
  if(!t||t.owner_id!==u.user_id||(t.group_id&&!isMember_(u.user_id,t.group_id))) throw new Error('Tâche inaccessible.');
  const f=form||{}, title=String(f.title||'').trim().slice(0,120), due=f.dueAt?new Date(f.dueAt):null;
  if(!title||(due&&isNaN(due.getTime()))) throw new Error('Titre ou date invalide.');
  updateRow_('CommunityTasks',t._row,{title,description:String(f.description||'').slice(0,1000),due_at:due?due.toISOString():''}); return {ok:true};
}
function statusPeers_(uid) { const ms=rows_('Memberships').filter(m=>m.status==='ACTIVE'), groups=new Set(ms.filter(m=>m.user_id===uid).map(m=>m.group_id)); return new Set(ms.filter(m=>groups.has(m.group_id)).map(m=>m.user_id).concat([uid])); }
function communityStatuses() {
  const u=activeUser_(), peers=statusPeers_(u.user_id);
  return rows_('CommunityStatuses').filter(s=>s.state==='ACTIVE'&&new Date(s.expires_at).getTime()>Date.now()&&peers.has(s.user_id)).reverse().map(s=>({id:s.status_id,body:s.body||'',name:(userById_(s.user_id)||{}).display_name||'Membre',mine:s.user_id===u.user_id,createdAt:s.created_at,mime:s.mime_type||'',hasFile:!!s.file_id}));
}
function saveCommunityStatus(f) {
  const u=activeUser_(), d=f||{}, body=String(d.body||'').trim().slice(0,1000); let fileId='', mime='';
  if(d.file){mime=String(d.file.mimeType||''); if(!/^(image\/(jpeg|png|webp)|video\/(mp4|webm))$/.test(mime)) throw new Error('Format non pris en charge.');
    const bytes=Utilities.base64Decode(String(d.file.base64||'')); if(bytes.length>4*1024*1024) throw new Error('Fichier limité à 4 Mo.');
    fileId=mediaFolder_().createFile(Utilities.newBlob(bytes,mime,String(d.file.name||'statut').replace(/[\\/]/g,'_').slice(0,100))).getId(); }
  if(!body&&!fileId) throw new Error('Ajoutez un texte ou un média.');
  checkText_(body); append_('CommunityStatuses',{status_id:id_(),user_id:u.user_id,body,file_id:fileId,mime_type:mime,expires_at:new Date(Date.now()+86400000).toISOString(),created_at:now_(),state:'ACTIVE'}); return {ok:true};
}
function communityStatusFile(id) {
  const u=activeUser_(), s=rows_('CommunityStatuses').find(x=>x.status_id===String(id)&&x.state==='ACTIVE'&&new Date(x.expires_at).getTime()>Date.now()&&statusPeers_(u.user_id).has(x.user_id));
  if(!s||!s.file_id) throw new Error('Média indisponible.');
  return {mimeType:s.mime_type,base64:Utilities.base64Encode(DriveApp.getFileById(s.file_id).getBlob().getBytes())};
}
function removeCommunityStatus(id) {
  const u=activeUser_(), s=rows_('CommunityStatuses').find(x=>x.status_id===String(id)&&x.user_id===u.user_id);
  if(!s) throw new Error('Statut introuvable.'); updateRow_('CommunityStatuses',s._row,{state:'REMOVED'}); return {ok:true};
}
function scheduleCommunityPost(f) {
  const u=activeUser_(), d=f||{}, gid=String(d.groupId||''), cid=String(d.conversationId||''), body=String(d.body||'').trim().slice(0,5000), when=new Date(d.sendAt);
  if(!body||isNaN(when.getTime())||when.getTime()<=Date.now()) throw new Error('Indiquez un texte et une date future.');
  if(gid?(!isMember_(u.user_id,gid)||!groupById_(gid)):!rows_('Conversations').some(c=>c.conversation_id===cid&&c.status==='ACTIVE'&&JSON.parse(c.participant_ids_json||'[]').includes(u.user_id))) throw new Error('Conversation inaccessible.');
  checkText_(body); append_('ScheduledPosts',{schedule_id:id_(),user_id:u.user_id,group_id:gid,conversation_id:cid,body,send_at:when.toISOString(),state:'WAITING',created_at:now_()}); return {ok:true};
}
function communityScheduled() {
  const u=activeUser_();
  return rows_('ScheduledPosts').filter(x=>x.user_id===u.user_id)
    .slice(-30).reverse().map(x=>({id:x.schedule_id,body:x.body,sendAt:isoDate_(x.send_at),state:x.state}));
}
function cancelCommunityPost(id) {
  const u=activeUser_(), x=rows_('ScheduledPosts').find(r=>r.schedule_id===String(id)&&r.user_id===u.user_id&&r.state==='WAITING');
  if(!x) throw new Error('Message programmé introuvable.'); updateRow_('ScheduledPosts',x._row,{state:'CANCELLED'}); return {ok:true};
}
function installCommunityScheduler_() {
  if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='publishCommunityScheduled')) ScriptApp.newTrigger('publishCommunityScheduled').timeBased().everyMinutes(1).create();
}
// À lancer dans l’éditeur pour installer le déclencheur si nécessaire.
function repairMessageScheduler() {
  installCommunityScheduler_();
  return 'Déclencheur de messagerie programmée installé ou déjà présent.';
}
function publishCommunityScheduled() {
  lock_(()=>{
    const due=rows_('ScheduledPosts').filter(x=>x.state==='WAITING' && new Date(x.send_at).getTime()<=Date.now());
    due.forEach(x=>{
      try {
        const u=userById_(x.user_id), g=x.group_id?groupById_(x.group_id):null;
        const c=x.conversation_id?rows_('Conversations').find(v=>v.conversation_id===x.conversation_id&&v.status==='ACTIVE'):null;
        const permitted=u&&u.status==='ACTIVE'&&(x.group_id
          ? g&&isMember_(u.user_id,x.group_id)&&(g.post_mode!=='ADMINS'||isAdminUser_(u))
          : c&&JSON.parse(c.participant_ids_json||'[]').includes(u.user_id));
        if(!permitted){updateRow_('ScheduledPosts',x._row,{state:'CANCELLED'});return;}
        checkText_(x.body);
        if(!messages_().some(p=>p.post_id===x.schedule_id)) {
          append_('Posts',{post_id:x.schedule_id,group_id:x.group_id||'',conversation_id:x.conversation_id||'',author_user_id:u.user_id,body:x.body,created_at:now_(),status:'ACTIVE'});
          try {
            if(c){
              updateRow_('Conversations',c._row,{updated_at:now_()});
              JSON.parse(c.participant_ids_json||'[]').filter(id=>id!==u.user_id).forEach(id=>notify_(id,'DM','💬 '+u.display_name,x.body.slice(0,80)));
            }
            notifyMentions_(u,x.body,x.group_id||'',c);
          } catch(notificationError) {
            console.error('Notification scheduled message '+x.schedule_id+': '+String(notificationError));
          }
        }
        updateRow_('ScheduledPosts',x._row,{state:'SENT'});
      } catch(e) {
        console.error('Scheduled message '+x.schedule_id+': '+String(e));
        updateRow_('ScheduledPosts',x._row,{state:'FAILED'});
      }
    });
  });
}
function communityTyping(conversationId,typing) {
  const u=activeUser_(), c=rows_('Conversations').find(x=>x.conversation_id===String(conversationId)&&x.status==='ACTIVE');
  if(!c||!JSON.parse(c.participant_ids_json||'[]').includes(u.user_id)) throw new Error('Conversation inaccessible.');
  if(typing===true) lock_(()=>{const t=rows_('TypingSignals').find(x=>x.user_id===u.user_id&&x.conversation_id===c.conversation_id);if(t)updateRow_('TypingSignals',t._row,{updated_at:now_()});else append_('TypingSignals',{signal_id:id_(),user_id:u.user_id,conversation_id:c.conversation_id,updated_at:now_()});});
  return rows_('TypingSignals').filter(x=>x.conversation_id===c.conversation_id&&x.user_id!==u.user_id&&Date.now()-new Date(x.updated_at).getTime()<12000).map(x=>(userById_(x.user_id)||{}).display_name||'Membre');
}
function communityReaders(id) {
  const u=activeUser_(); return rows_('AnnouncementReads').filter(x=>x.user_id===u.user_id).map(x=>x.announcement_id);
}
function ackCommunityAnnouncement(id) {
  const u=activeUser_(), a=rows_('Announcements').find(x=>x.announcement_id===String(id)&&x.status==='ACTIVE'); if(!a) throw new Error('Annonce introuvable.');
  lock_(()=>{if(!rows_('AnnouncementReads').some(x=>x.user_id===u.user_id&&x.announcement_id===a.announcement_id)) append_('AnnouncementReads',{read_id:id_(),announcement_id:a.announcement_id,user_id:u.user_id,read_at:now_()});}); return {ok:true};
}
function communityDocuments(query) {
  activeUser_(); const q=String(query||'').trim().toLowerCase().slice(0,100); if(!q) return [];
  return rows_('Resources').filter(r=>r.status==='ACTIVE').filter(r=>{
    let content=String(r.title)+' '+String(r.description)+' '+String(r.category);
    if(r.drive_file_id&&/\.(txt|csv)$/i.test(String(r.file_name||''))) {try{content+=' '+DriveApp.getFileById(r.drive_file_id).getBlob().getDataAsString().slice(0,100000);}catch(e){}}
    return content.toLowerCase().includes(q);
  }).slice(-50).reverse().map(r=>({id:r.res_id,title:r.title,description:r.description||'',hasFile:!!r.drive_file_id,link:r.link||''}));
}

// Fiche de profil affichée depuis les photos de l’interface.
function getMemberCard(userId) {
  const me=activeUser_(), u=userById_(String(userId||''));
  if(!u||u.status!=='ACTIVE') throw new Error('Profil indisponible.');
  const mine=me.user_id===u.user_id;
  const conversation=mine?false:rows_('Conversations').some(c=>{
    if(c.status!=='ACTIVE') return false;
    const ids=JSON.parse(c.participant_ids_json||'[]');
    return ids.includes(me.user_id)&&ids.includes(u.user_id);
  });
  if(!mine&&!canMessage_(me,u)&&!conversation) throw new Error('Profil indisponible.');
  return {id:u.user_id,name:u.display_name||'',photo:profilePhotoData_(u),mine,
    bio:u.bio||'',city:u.city||'',region:u.region||'',country:u.country||'',skills:u.skills||''};
}

// La fiche charge la grande photo à la demande. Les listes utilisent la miniature.
function profilePhotoData_(u) {
  if(u.avatar_file_id) {
    try {
      const blob=DriveApp.getFileById(String(u.avatar_file_id)).getBlob();
      return 'data:image/jpeg;base64,'+Utilities.base64Encode(blob.getBytes());
    } catch(e) { console.warn('Photo de profil indisponible : '+String(e)); }
  }
  return String(u.avatar_data||'');
}

function isoDate_(value) { const d=new Date(value);return value&&!isNaN(d.getTime())?d.toISOString():''; }

function retireProfilePhoto_(id) {
  if(!id)return;
  try{DriveApp.getFileById(String(id)).setTrashed(true);}catch(err){console.warn('Ancienne photo non déplacée vers la corbeille : '+String(err));}
}

// Traduction des légendes publiques du diaporama.
function getBannerTranslations(language, lines) {
  const lang=String(language||'').toLowerCase();
  if(!/^[a-z]{2,3}$/.test(lang)||!Array.isArray(lines)||lines.length>20) return null;
  const pairs=lines.map(p=>[String(p[0]||'').slice(0,220),String(p[1]||'').slice(0,220)]);
  const key='banner-v3-'+lang+'-'+sha256_(JSON.stringify(pairs)).slice(0,20);
  const cache=CacheService.getScriptCache(), saved=cache.get(key);
  if(saved) return JSON.parse(saved);
  try {
    const separator='\n###\n';
    const flat=pairs.reduce((a,p)=>a.concat(p),[]);
    const translated=LanguageApp.translate(flat.map(s=>s||'—').join(separator),'en',lang).split(/\s*###\s*/);
    if(translated.length!==flat.length) return null;
    const result=pairs.map((p,i)=>[translated[i*2].trim(),p[1]?translated[i*2+1].trim():'']);
    cache.put(key,JSON.stringify(result),21600);
    return result;
  } catch(e) { return null; }
}

import { firebaseConfig as C } from "./firebase-config.js";
import { FONCTION_URL } from "./fonction-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, GoogleAuthProvider, signInWithPopup } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs, serverTimestamp, addDoc, deleteDoc, orderBy, limit, increment, startAfter, getCountFromServer, writeBatch } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const $ = (s) => document.querySelector(s), app = $("#app"), nav = $("#nav");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const cap = (s) => s.trim().charAt(0).toUpperCase() + s.trim().slice(1);
if (!C.apiKey || C.apiKey.startsWith("COLLE")) {
  app.innerHTML = '<div class="card"><h2>Configuration manquante</h2><p>Ouvre le fichier firebase-config.js et colle ta configuration Firebase.</p></div>';
  throw new Error("config");
}
const auth = getAuth(initializeApp(C)), db = getFirestore();
let S = { u: null, p: null, admin: false }, busy = false;
document.querySelector(".top").insertAdjacentHTML("beforeend", '<a id="bell" class="bell hidden" href="#notifications">🔔<span class="b" id="bc"></span></a>');

const ERR = {
  "auth/email-already-in-use": "Cette adresse e-mail a déjà un compte.",
  "auth/invalid-credential": "E-mail ou mot de passe incorrect.",
  "auth/invalid-email": "Adresse e-mail invalide.",
  "auth/weak-password": "Mot de passe trop faible (8 caractères minimum).",
  "auth/too-many-requests": "Trop d'essais. Réessaie dans quelques minutes.",
  "auth/network-request-failed": "Problème de connexion internet."
};
const msg = (e) => ERR[e.code] || "Une erreur est survenue : " + (e.code || e.message);
const say = (t, ok) => { const m = $("#m"); if (m) { m.textContent = t; m.className = ok ? "ok" : "err"; } };
const show = (h, tabs) => { document.body.classList.remove("w"); app.innerHTML = h; nav.classList.toggle("hidden", !tabs); $("#bell").classList.toggle("hidden", !tabs); window.scrollTo(0, 0); };

async function load() {
  const id = S.u.uid;
  const [p, a] = await Promise.all([getDoc(doc(db, "users", id)), getDoc(doc(db, "admins", id))]);
  S.p = p.exists() ? p.data() : null;
  S.admin = a.exists();
}

function navBar() {
  refreshBell();
  const h = location.hash || "#accueil";
  const items = [["#accueil", "Accueil"], ["#poser", "Poser"], ["#ressources", "Ressources"], ["#reviser", "Réviser"], ["#profil", "Profil"]];
  if (S.admin) items.push(["#admin", "Administration"]);
  nav.innerHTML = items.map(([k, t]) => `<a href="${k}" class="${h === k ? "on" : ""}">${t}${k === "#admin" ? ' <span class="b" id="bd"></span>' : ""}</a>`).join("");
  if (S.admin) getDocs(query(collection(db, "users"), where("status", "==", "pending"))).then((s) => { const b = $("#bd"); if (b) b.textContent = s.size || ""; }).catch(() => {});
}

function route() {
  if (!S.u) return location.hash && location.hash !== "#accueil" ? authView() : landing();
  const st = S.admin ? "authorized" : S.p?.status;
  if (st === "authorized") {
    if (!S.admin && !S.p.year) return yearForm();
    if (!wf.has()) return welcome();
    const [h, a] = location.hash.slice(1).split("/");
    if (h === "profil") return profil();
    if (h === "admin" && S.admin) return admin();
    if (h === "annee") return yearPage(Number(a));
    if (h === "poser") return ask(a);
    if (h === "ressources") return resPage();
    if (h === "notifications") return notifs();
    if (h === "reviser") return reviser();
    if (h === "fiche" && a) return fiche(a);
    if (h === "q" && a) return detail(a);
    return home();
  }
  if (st === "refused") return wait("Ton inscription n'a pas été acceptée. Contacte l'administration.");
  if (st === "pending") return wait("Ton compte est en attente de validation par l'administration de l'IUT de Gestion. Tu pourras accéder au site dès qu'il sera validé.", true);
  completeProfile();
}

onAuthStateChanged(auth, async (u) => {
  if (busy) return;
  if (!u) wf.clear();
  S = { u, p: null, admin: false };
  if (u) {
    show('<div class="card"><p>Chargement…</p></div>');
    try { await load(); } catch (e) {
      show(`<div class="card"><p class="err">Erreur de lecture : ${esc(e.code || e.message)}</p><button id="o">Se déconnecter</button></div>`);
      $("#o").onclick = () => signOut(auth);
      return;
    }
  }
  if (u) ensureSearch();
  route();
});
addEventListener("hashchange", route);

function landing() {
  show(`<div class="land-hero"><div class="land-logos"><span class="badge"><img src="logo-iutg.png" alt="IUT de Gestion"></span><span class="badge"><img src="logo-ul.png" alt="Université de Lomé"></span></div>
<h1>L'entraide entre étudiants<br>de l'IUT de Gestion</h1>
<p class="land-sub">Poser une question, partager un document, réviser avec des fiches préparées pour toi, dans un espace réservé aux étudiants de l'Université de Lomé.</p>
<div class="row land-cta"><button id="l-up">Créer un compte</button><button class="alt" id="l-in">Se connecter</button></div></div>
<div class="card land-c"><div class="land-f"><div><span>❓</span><h3>Poser une question</h3><p>Bloqué sur un exercice ou un cours ? Demande, un autre étudiant t'aide.</p></div>
<div><span>📚</span><h3>Partager des ressources</h3><p>Annales, résumés, liens utiles, classés par année et par matière.</p></div>
<div><span>✨</span><h3>Réviser autrement</h3><p>Colle ton cours, obtiens une fiche de révision et un quiz pour t'entraîner.</p></div></div></div>
<div class="card land-c"><h3>Comment ça marche</h3>
<p><b>1.</b> Tu t'inscris avec ton adresse e-mail.<br><b>2.</b> L'administration vérifie ton inscription (sous 24 h ouvrées en général).<br><b>3.</b> Tu accèdes à tout le site et tu participes.</p></div>
<div class="land-foot">Gratuit · Réservé aux étudiants de l'Université de Lomé · Espace modéré<br>Université de Lomé — IUT de Gestion</div>`);
  $("#l-up").onclick = () => authView("up");
  $("#l-in").onclick = () => authView();
}

function authView(mode = "in") {
  const reg = mode === "up";
  show(`<div class="card"><div class="tabs"><button class="${reg ? "alt" : ""}" id="ti">Se connecter</button><button class="${reg ? "" : "alt"}" id="tu">S'inscrire</button></div>
<form id="f">${reg ? '<input id="n" placeholder="Nom" required><input id="pr" placeholder="Prénom" required>' : ""}
<input id="e" type="email" placeholder="Adresse e-mail" required>
<input id="p" type="password" placeholder="Mot de passe" minlength="8" required>
${reg ? '<input id="p2" type="password" placeholder="Confirmer le mot de passe" required><label class="chk"><input id="c" type="checkbox"><span>Je suis étudiant de l\'IUT de Gestion de l\'Université de Lomé</span></label>' : ""}
<p id="m"></p><button id="go">${reg ? "Créer mon compte" : "Se connecter"}</button></form>
<p class="sep">ou</p><button type="button" class="alt" id="gg">Continuer avec Google</button><p><small>Si la connexion Google échoue, ouvre ce site dans Chrome ou utilise ton e-mail.</small></p>
${reg ? "" : '<p><a href="#" id="fg">Mot de passe oublié ?</a></p>'}</div>`);
  $("#ti").onclick = () => authView("in");
  $("#tu").onclick = () => authView("up");
  $("#gg").onclick = async () => {
    say("");
    try { await signInWithPopup(auth, new GoogleAuthProvider()); }
    catch (x) {
      if (["auth/popup-closed-by-user", "auth/cancelled-popup-request"].includes(x.code)) return;
      say(x.code === "auth/popup-blocked" ? "Autorise les fenêtres pop-up pour ce site, puis réessaie." : x.code === "auth/account-exists-with-different-credential" ? "Cette adresse a déjà un compte. Connecte-toi avec ton e-mail et ton mot de passe." : msg(x));
    }
  };
  const f = $("#f");
  const upd = () => { if (reg) $("#go").disabled = !($("#n").value.trim() && $("#pr").value.trim() && $("#p").value.length >= 8 && $("#p").value === $("#p2").value && $("#c").checked); };
  f.oninput = upd; f.onchange = upd; upd();
  if (!reg) $("#fg").onclick = async (ev) => {
    ev.preventDefault();
    const e = $("#e").value.trim();
    if (!e) return say("Saisis ton e-mail dans le champ ci-dessus.");
    try { await sendPasswordResetEmail(auth, e); } catch (x) { if (x.code !== "auth/user-not-found") return say(msg(x)); }
    say("Si cette adresse existe, un e-mail vient d'être envoyé.", 1);
  };
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    $("#go").disabled = true; say("");
    const e = $("#e").value.trim(), p = $("#p").value;
    try {
      if (!reg) { await signInWithEmailAndPassword(auth, e, p); return; }
      busy = true;
      const c = await createUserWithEmailAndPassword(auth, e, p), id = c.user.uid;
      const nom = cap($("#n").value), pr = cap($("#pr").value), displayName = `${pr} ${nom[0]}.`;
      await setDoc(doc(db, "users", id), { nom, prenom: pr, email: c.user.email, displayName, status: "pending", certifieEtudiant: true, certifieLe: serverTimestamp(), creeLe: serverTimestamp() });
      await setDoc(doc(db, "publicProfiles", id), { displayName, nomLower: displayName.toLowerCase() });
      busy = false; S.u = c.user; await load(); route();
    } catch (x) {
      busy = false;
      if (auth.currentUser) { S.u = auth.currentUser; try { await load(); } catch (y) {} route(); return; }
      say(msg(x)); $("#go").disabled = false;
    }
  };
}

let wd = false;
const wf = {
  has: () => { if (wd) return true; try { return !!sessionStorage.getItem("w"); } catch (e) { return false; } },
  set: () => { wd = true; try { sessionStorage.setItem("w", "1"); } catch (e) {} },
  clear: () => { wd = false; try { sessionStorage.removeItem("w"); } catch (e) {} }
};

function welcome() {
  show(`<div class="wel"><div class="logos"><div class="badge"><img src="logo-iutg.png" alt="IUT de Gestion"></div><div class="badge"><img src="logo-ul.png" alt="Université de Lomé"></div></div><div class="wc"><h2>Bienvenue, ${esc(S.p?.prenom || S.p?.displayName || "administrateur")}</h2><p>Plateforme d'entraide des étudiants de l'IUT de Gestion – Université de Lomé</p><button id="go">Continuer</button></div></div>`);
  document.body.classList.add("w");
  const go = () => { clearTimeout(t); if (!document.body.classList.contains("w")) return; wf.set(); route(); };
  const t = setTimeout(go, 5000);
  $("#go").onclick = go;
}

function completeProfile() {
  const parts = (S.u.displayName || "").trim().split(/\s+/).filter(Boolean);
  const nom0 = parts.length > 1 ? parts[parts.length - 1] : "", pr0 = parts.length > 1 ? parts.slice(0, -1).join(" ") : parts[0] || "";
  show(`<div class="card"><h2>Compléter mon profil</h2><p>Une dernière étape avant de continuer.</p><form id="f"><input id="n" placeholder="Nom" value="${esc(nom0)}" required><input id="pr" placeholder="Prénom" value="${esc(pr0)}" required><label class="chk"><input id="c" type="checkbox"><span>Je suis étudiant de l'IUT de Gestion de l'Université de Lomé</span></label><p id="m"></p><div class="row"><button id="go">Continuer</button><button type="button" class="alt" id="o">Se déconnecter</button></div></form></div>`);
  $("#o").onclick = () => signOut(auth);
  const f = $("#f"), upd = () => { $("#go").disabled = !($("#n").value.trim() && $("#pr").value.trim() && $("#c").checked); };
  f.oninput = upd; f.onchange = upd; upd();
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    $("#go").disabled = true;
    const id = S.u.uid, nom = cap($("#n").value), pr = cap($("#pr").value), displayName = `${pr} ${nom[0]}.`;
    try {
      await setDoc(doc(db, "users", id), { nom, prenom: pr, email: S.u.email, displayName, status: "pending", certifieEtudiant: true, certifieLe: serverTimestamp(), creeLe: serverTimestamp() });
      await setDoc(doc(db, "publicProfiles", id), { displayName, nomLower: displayName.toLowerCase() });
      await load(); route();
    } catch (x) { say(msg(x)); $("#go").disabled = false; }
  };
}

function wait(t, r) {
  show(`<div class="card"><h2>${S.p ? "Bonjour " + esc(S.p.prenom) : "Compte"}</h2><p>${esc(t)}</p><div class="row">${r ? '<button id="r">Actualiser</button>' : ""}<button class="alt" id="o">Se déconnecter</button></div></div>`);
  $("#o").onclick = () => signOut(auth);
  if (r) $("#r").onclick = async () => { await load(); route(); };
}

let SINCE = Number(sessionStorage.getItem("since") || 0) || Number(localStorage.getItem("lv") || 0);
try { sessionStorage.setItem("since", SINCE); localStorage.setItem("lv", Date.now()); } catch (e) {}
const isNew = (d) => SINCE > 0 && d.authorId !== S.u?.uid && (d.creeLe?.seconds || 0) * 1000 > SINCE;
const CACHE = {};
const bust = () => Object.keys(CACHE).forEach((k) => delete CACHE[k]);
async function cached(key, fn) {
  const c = CACHE[key];
  if (c && Date.now() - c.t < 120000) return c.v;
  const v = await fn();
  CACHE[key] = { t: Date.now(), v };
  return v;
}
const D = (t) => (t?.seconds ? new Date(t.seconds * 1000).toLocaleDateString("fr-FR") : "");
const Y = ["", "1ère année", "2ème année", "3ème année"];
const docs = (s) => s.docs.map((d) => ({ id: d.id, ...d.data() }));
const byDate = (a, b) => (b.creeLe?.seconds || 0) - (a.creeLe?.seconds || 0);
const qItem = (d) => `<a class="q" href="#q/${d.id}"><b>${esc(d.titre)}</b>${isNew(d) ? ' <span class="nv">Nouveau</span>' : ""}<br><small>${esc(d.matiere)} · ${esc(d.authorName)} · ${D(d.creeLe)} · ${d.nbReponses || 0} réponse(s)</small></a>`;
const br = (t) => esc(t).replace(/\n/g, "<br>");

async function list(sel, q, sort, key) {
  try {
    const r = await (key ? cached(key, async () => docs(await getDocs(q))) : (async () => docs(await getDocs(q)))());
    if (sort) r.sort(byDate);
    $(sel).innerHTML = r.map(qItem).join("") || "<p>Aucune question pour le moment.</p>";
  } catch (x) { $(sel).innerHTML = `<p class="err">${esc(x.code || x.message)}</p>`; }
}

function yearForm() {
  show(`<div class="card"><h2>Ton année</h2><form id="f"><select id="y"><option value="1">1ère année</option><option value="2">2ème année</option><option value="3">3ème année</option></select><input id="fi" placeholder="Filière (ex. : Finance-Comptabilité)" maxlength="60" required><p id="m"></p><button>Continuer</button></form></div>`);
  $("#f").onsubmit = async (ev) => {
    ev.preventDefault();
    const v = { year: Number($("#y").value), filiere: $("#fi").value.trim() };
    try {
      await updateDoc(doc(db, "users", S.u.uid), v);
      await updateDoc(doc(db, "publicProfiles", S.u.uid), v);
      S.p = { ...S.p, ...v }; route();
    } catch (x) { say(msg(x)); }
  };
}

function home() {
  show(`<div class="card"><h2>Bienvenue, ${esc(S.p?.displayName || "administrateur")}</h2><div class="years">${[1, 2, 3].map((n) => `<a href="#annee/${n}" class="${S.p?.year === n ? "mine" : ""}">${Y[n]}</a>`).join("")}</div></div><div class="card"><h2>Dernières questions</h2><div id="l">Chargement…</div></div>`, 1);
  navBar();
  list("#l", query(collection(db, "questions"), orderBy("creeLe", "desc"), limit(10)), false, "home");
}

async function yearPage(n) {
  show(`<div class="card"><h2>${Y[n] || "Année"}</h2><input id="s" placeholder="Rechercher parmi les questions affichées"><a class="btn" href="#poser/${n}">Poser une question</a><div id="l">Chargement…</div><div id="mm"></div></div>`, 1);
  navBar();
  let r = [], last = null, more = false;
  const fail = (x) => { $("#l").innerHTML = `<p class="err">${esc(x.code === "failed-precondition" ? "Il manque un index Firestore : suis les étapes du fichier ETAPE6A.txt." : x.code || x.message)}</p>`; };
  const page = async (after) => {
    const s = await getDocs(query(collection(db, "questions"), where("year", "==", n), orderBy("creeLe", "desc"), ...(after ? [startAfter(after)] : []), limit(30)));
    return { r: docs(s), last: s.docs[s.docs.length - 1] || null, more: s.size === 30 };
  };
  const apply = (p, add) => { r = add ? r.concat(p.r) : p.r; last = p.last; more = p.more; draw(); };
  const draw = () => {
    const t = $("#s").value.toLowerCase();
    $("#l").innerHTML = r.filter((x) => (x.titre + " " + x.matiere + " " + x.description).toLowerCase().includes(t)).map(qItem).join("") || "<p>Aucune question trouvée.</p>";
    $("#mm").innerHTML = more ? `<button class="alt" id="vm">Voir plus</button>${t ? "<p><small>Clique sur Voir plus pour chercher plus loin.</small></p>" : ""}` : "";
    if (more) $("#vm").onclick = async () => { try { apply(await page(last), true); } catch (x) { fail(x); } };
  };
  $("#s").oninput = draw;
  try { apply(await cached("y" + n, () => page(null))); } catch (x) { fail(x); }
}

function ask(n) {
  const sel = Number(n) || S.p?.year;
  show(`<div class="card"><h2>Poser une question</h2><form id="f"><select id="y">${[1, 2, 3].map((k) => `<option value="${k}" ${k === sel ? "selected" : ""}>${Y[k]}</option>`).join("")}</select><input id="t" placeholder="Titre" maxlength="150" required><input id="mt" placeholder="Matière" maxlength="60" required><textarea id="d" placeholder="Décris ta question" maxlength="5000" required></textarea><p id="m"></p><button>Publier</button></form></div>`, 1);
  navBar();
  const ms = [];
  attachMentions($("#d"), ms);
  $("#f").onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      const mn = pickMentions($("#d").value, ms);
      const r = await addDoc(collection(db, "questions"), { titre: $("#t").value.trim(), matiere: $("#mt").value.trim(), description: $("#d").value.trim(), year: Number($("#y").value), authorId: S.u.uid, authorName: S.p.displayName, creeLe: serverTimestamp(), nbReponses: 0, ...(mn.length ? { mentions: mn } : {}) });
      await notify(mn, "mention", r.id, $("#t").value.trim());
      bust(); location.hash = "#q/" + r.id;
    } catch (x) { say(msg(x)); }
  };
}

async function report(qid, aid, extrait, res) {
  const t3 = res ? "Droits d’auteur" : "Hors sujet", n = prompt("Motif du signalement :\n1 = Spam\n2 = Contenu inapproprié\n3 = " + t3 + "\n4 = Autre");
  const motif = ["", "Spam", "Contenu inapproprié", t3, "Autre"][Number(n)];
  if (!motif) return;
  const txt = (prompt("Précisions (facultatif) :") || "").slice(0, 300), target = res || aid || qid;
  try {
    await setDoc(doc(db, "reports", S.u.uid + "_" + target), { target, type: res ? "resource" : aid ? "answer" : "question", qid: res ? "" : qid, aid: aid || "", motif, detail: txt, extrait: extrait.slice(0, 120), reporterId: S.u.uid, creeLe: serverTimestamp() });
    alert("Merci, le signalement a été envoyé.");
  } catch (x) { alert(x.code === "permission-denied" ? "Tu as déjà signalé ce contenu." : msg(x)); }
}

async function detail(id) {
  show('<div class="card"><p>Chargement…</p></div>', 1);
  navBar();
  try {
    const qs = await getDoc(doc(db, "questions", id));
    if (!qs.exists()) { show('<div class="card"><p>Cette question n\'existe pas ou a été supprimée.</p></div>', 1); navBar(); return; }
    const q = qs.data(), mine = q.authorId === S.u.uid;
    const A = docs(await getDocs(query(collection(db, "questions", id, "answers"), orderBy("creeLe"))));
    show(`<div class="card"><h2>${esc(q.titre)}</h2><small>${Y[q.year]} · ${esc(q.matiere)} · ${esc(q.authorName)} · ${D(q.creeLe)}</small><p>${hl(q.description, q.mentions)}</p><div class="row">${S.admin || mine ? '<button class="alt" id="dq">Supprimer</button>' : ""}${mine ? "" : '<button class="alt" data-r="q">Signaler</button>'}<button class="alt" id="inv">Inviter quelqu'un à répondre</button></div><div id="ip" class="hidden"><input id="iq" placeholder="Nom de la personne"><div id="ir"></div><div id="ic"></div><button id="is">Envoyer l'invitation</button></div></div>
<div class="card"><h2>${A.length} réponse(s)</h2>${A.map((a) => { const own = a.authorId === S.u.uid; return `<div class="item"><div><b>${esc(a.authorName)}</b> <small>${D(a.creeLe)}</small><br>${hl(a.texte, a.mentions)}</div><div class="row">${own ? "" : `<button class="alt" data-r="${a.id}">Signaler</button>`}${S.admin || own ? `<button class="alt" data-a="${a.id}">Supprimer</button>` : ""}</div></div>`; }).join("")}
<form id="f"><textarea id="r" placeholder="Ta réponse" maxlength="3000" required></textarea><p id="m"></p><button>Répondre</button></form></div>`, 1);
    navBar();
    const ms = [];
    attachMentions($("#r"), ms);
    $("#f").onsubmit = async (ev) => {
      ev.preventDefault();
      try {
        const mn = pickMentions($("#r").value, ms);
        await addDoc(collection(db, "questions", id, "answers"), { texte: $("#r").value.trim(), authorId: S.u.uid, authorName: S.p.displayName, creeLe: serverTimestamp(), ...(mn.length ? { mentions: mn } : {}) });
        await updateDoc(doc(db, "questions", id), { nbReponses: increment(1) });
        bust();
        if (!mine) { try { await setDoc(doc(db, "notifications", q.authorId, "items", "reponse_" + id + "_" + S.u.uid), { type: "reponse", from: S.u.uid, fromName: S.p.displayName, qid: id, titre: q.titre.slice(0, 150), lu: false, creeLe: serverTimestamp() }); } catch (e) {} }
        await notify(mn, "mention", id, q.titre);
        detail(id);
      } catch (x) { say(msg(x)); }
    };
    const ch = [];
    let tm;
    $("#inv").onclick = () => $("#ip").classList.toggle("hidden");
    $("#iq").oninput = () => {
      clearTimeout(tm);
      tm = setTimeout(async () => {
        try {
          const R = (await searchUsers($("#iq").value)).filter((x) => !ch.some((c) => c.uid === x.id));
          $("#ir").innerHTML = R.map((x) => `<button type="button" class="alt" data-ip="${x.id}" data-inm="${esc(x.displayName)}">${esc(x.displayName)} · ${Y[x.year] || ""}</button>`).join(" ");
          document.querySelectorAll("[data-ip]").forEach((b) => (b.onclick = () => {
            if (ch.length >= 3) return;
            ch.push({ uid: b.dataset.ip, name: b.dataset.inm });
            $("#ir").innerHTML = ""; $("#iq").value = "";
            $("#ic").innerHTML = "<p>À inviter : " + ch.map((c) => `<b>${esc(c.name)}</b>`).join(", ") + "</p>";
          }));
        } catch (e) {}
      }, 300);
    };
    $("#is").onclick = async () => {
      if (!ch.length) return alert("Choisis au moins une personne.");
      await notify(ch, "invite", id, q.titre);
      alert("Invitation envoyée.");
      ch.length = 0; $("#ic").innerHTML = ""; $("#ip").classList.add("hidden");
    };
    if ($("#dq")) $("#dq").onclick = async () => { if (confirm("Supprimer cette question ?")) { await deleteDoc(doc(db, "questions", id)); bust(); location.hash = "#accueil"; } };
    document.querySelectorAll("[data-a]").forEach((b) => (b.onclick = async () => { if (confirm("Supprimer cette réponse ?")) { await deleteDoc(doc(db, "questions", id, "answers", b.dataset.a)); detail(id); } }));
    document.querySelectorAll("[data-r]").forEach((b) => (b.onclick = () => { const a = A.find((x) => x.id === b.dataset.r); report(id, a ? a.id : "", a ? a.texte : q.titre); }));
  } catch (x) { show(`<div class="card"><p class="err">${esc(x.code || x.message)}</p></div>`, 1); navBar(); }
}

async function reports() {
  const G = {};
  docs(await getDocs(collection(db, "reports"))).forEach((r) => { (G[r.target] ||= []).push(r); });
  const gs = Object.values(G).sort((a, b) => b.length - a.length);
  $("#l").innerHTML = gs.map((g) => `<div class="item"><div><b>${esc(g[0].extrait)}</b><br><small>${{ answer: "Réponse", resource: "Ressource" }[g[0].type] || "Question"} · ${g.length} signalement(s) · ${[...new Set(g.map((r) => r.motif))].map(esc).join(", ")}</small></div><div class="row"><a class="btn" href="${g[0].type === "resource" ? "#ressources" : "#q/" + g[0].qid}">Voir</a><button class="alt" data-ig="${g[0].target}">Ignorer</button><button data-del="${g[0].target}">Supprimer le contenu</button></div></div>`).join("") || "<p>Aucun signalement.</p>";
  const done = async (t, del) => {
    const g = G[t];
    try {
      if (del) await deleteDoc(g[0].type === "resource" ? doc(db, "resources", g[0].target) : g[0].type === "answer" ? doc(db, "questions", g[0].qid, "answers", g[0].aid) : doc(db, "questions", g[0].qid));
      await Promise.all(g.map((r) => deleteDoc(doc(db, "reports", r.id))));
      bust();
      admin("reports");
    } catch (x) { alert(msg(x)); }
  };
  document.querySelectorAll("[data-ig]").forEach((b) => (b.onclick = () => done(b.dataset.ig)));
  document.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => confirm("Supprimer ce contenu ?") && done(b.dataset.del, true)));
}


const LINK = /^https:\/\/(www\.|m\.)?(drive\.google\.com|docs\.google\.com|youtube\.com|youtu\.be)\/.+/;

async function resPage() {
  show('<div class="card"><h2>Ressources</h2><input id="s" placeholder="Rechercher une ressource"><button id="add">Ajouter une ressource</button><div id="l">Chargement…</div><div id="mm"></div></div>', 1);
  navBar();
  let r = [], last = null, more = false;
  const fail = (x) => { $("#l").innerHTML = `<p class="err">${esc(x.code || x.message)}</p>`; };
  const page = async (after) => {
    const s = await getDocs(query(collection(db, "resources"), orderBy("creeLe", "desc"), ...(after ? [startAfter(after)] : []), limit(50)));
    return { r: docs(s), last: s.docs[s.docs.length - 1] || null, more: s.size === 50 };
  };
  const apply = (p, add) => { r = add ? r.concat(p.r) : p.r; last = p.last; more = p.more; draw(); };
  const draw = () => {
    const t = $("#s").value.toLowerCase();
    $("#l").innerHTML = r.filter((x) => (x.nom + " " + x.authorName).toLowerCase().includes(t)).map((x) => `<div class="item"><div><b>${esc(x.nom)}</b><br><small>${esc(x.authorName)} · ${D(x.creeLe)} · ${x.nbOuvertures || 0} ouverture(s)</small></div><div class="row"><button data-o="${x.id}">Ouvrir</button>${x.authorId === S.u.uid ? "" : `<button class="alt" data-r="${x.id}">Signaler</button>`}${S.admin || x.authorId === S.u.uid ? `<button class="alt" data-d="${x.id}">Supprimer</button>` : ""}</div></div>`).join("") || "<p>Aucune ressource trouvée.</p>";
    $("#mm").innerHTML = more ? '<button class="alt" id="vm">Voir plus</button>' : "";
    if (more) $("#vm").onclick = async () => { try { apply(await page(last), true); } catch (x) { fail(x); } };
    document.querySelectorAll("[data-o]").forEach((b) => (b.onclick = async () => {
      const x = r.find((y) => y.id === b.dataset.o);
      window.open(x.lien, "_blank", "noopener");
      try { await updateDoc(doc(db, "resources", x.id), { nbOuvertures: increment(1) }); x.nbOuvertures = (x.nbOuvertures || 0) + 1; draw(); } catch (e) {}
    }));
    document.querySelectorAll("[data-d]").forEach((b) => (b.onclick = async () => {
      if (!confirm("Supprimer cette ressource ?")) return;
      try { await deleteDoc(doc(db, "resources", b.dataset.d)); bust(); r = r.filter((y) => y.id !== b.dataset.d); draw(); } catch (e) { alert(msg(e)); }
    }));
    document.querySelectorAll("[data-r]").forEach((b) => (b.onclick = () => { const x = r.find((y) => y.id === b.dataset.r); report("", "", x.nom, x.id); }));
  };
  $("#s").oninput = draw;
  $("#add").onclick = resForm;
  try { apply(await cached("res", () => page(null))); } catch (x) { fail(x); }
}

function resForm() {
  show(`<div class="card"><h2>Ajouter une ressource</h2><form id="f"><input id="n" placeholder="Nom de la ressource" minlength="2" maxlength="100" required><input id="u" type="url" placeholder="Lien (Google Drive ou YouTube)" required><p><small>Dans Google Drive, choisis « Tous les utilisateurs disposant du lien » pour que les autres puissent ouvrir.</small></p><p id="m"></p><div class="row"><button>Publier</button><button type="button" class="alt" id="c">Annuler</button></div></form></div>`, 1);
  navBar();
  $("#c").onclick = resPage;
  $("#f").onsubmit = async (ev) => {
    ev.preventDefault();
    const nom = $("#n").value.trim(), lien = $("#u").value.trim();
    if (!LINK.test(lien)) return say("Lien refusé : seuls les liens Google Drive et YouTube (en https) sont acceptés.");
    try {
      await addDoc(collection(db, "resources"), { nom, lien, authorId: S.u.uid, authorName: S.p.displayName, creeLe: serverTimestamp(), nbOuvertures: 0 });
      bust();
      resPage();
    } catch (x) { say(msg(x)); }
  };
}

const prefs = () => { try { return { reponses: true, mentions: true, ...JSON.parse(localStorage.getItem("np") || "{}") }; } catch (e) { return { reponses: true, mentions: true }; } };
let bellT = 0;
async function refreshBell(force) {
  if (!S.u || (!S.admin && S.p?.status !== "authorized")) return;
  if (!force && Date.now() - bellT < 180000) return;
  bellT = Date.now();
  const p = prefs(), c = [where("lu", "==", false)];
  let n = 0;
  if (p.reponses && p.mentions) n = null;
  else if (p.reponses) c.push(where("type", "==", "reponse"));
  else if (p.mentions) c.push(where("type", "in", ["mention", "invite"]));
  else n = 0;
  try {
    if (n === null || n !== 0 || p.reponses || p.mentions) n = (await getCountFromServer(query(collection(db, "notifications", S.u.uid, "items"), ...c))).data().count;
  } catch (e) { return; }
  const b = $("#bc");
  if (b) b.textContent = n || "";
}
setInterval(() => { if (!document.hidden) refreshBell(); }, 180000);

async function notifs() {
  show('<div class="card"><h2>Notifications</h2><div id="l">Chargement…</div></div>', 1);
  navBar();
  const T = { reponse: "a répondu à ta question", mention: "t'a mentionné dans", invite: "t'invite à répondre" };
  try {
    const p = prefs(), col = collection(db, "notifications", S.u.uid, "items");
    const N = docs(await getDocs(query(col, orderBy("creeLe", "desc"), limit(30)))).filter((n) => (n.type === "reponse" ? p.reponses : p.mentions));
    $("#l").innerHTML = (N.length ? '<button class="alt" id="all">Tout marquer comme lu</button>' : "") + (N.map((n) => `<a class="q" href="#q/${esc(n.qid)}" data-n="${n.id}">${n.lu ? "" : "● "}<b>${esc(n.fromName)}</b> ${T[n.type] || ""} : ${esc(n.titre)}<br><small>${D(n.creeLe)}</small></a>`).join("") || "<p>Aucune notification.</p>");
    document.querySelectorAll("[data-n]").forEach((a) => (a.onclick = () => {
      const n = N.find((x) => x.id === a.dataset.n);
      if (n && !n.lu) updateDoc(doc(col, n.id), { lu: true }).then(() => refreshBell(true)).catch(() => {});
    }));
    const all = $("#all");
    if (all) all.onclick = async () => {
      const bt = writeBatch(db);
      N.filter((n) => !n.lu).forEach((n) => bt.update(doc(col, n.id), { lu: true }));
      try { await bt.commit(); await refreshBell(true); notifs(); } catch (x) { alert(msg(x)); }
    };
    refreshBell(true);
  } catch (x) { $("#l").innerHTML = `<p class="err">${esc(x.code || x.message)}</p>`; }
}

async function searchUsers(t) {
  t = t.toLowerCase().trim();
  if (!t) return [];
  const s = await getDocs(query(collection(db, "publicProfiles"), where("nomLower", ">=", t), where("nomLower", "<=", t + "\uf8ff"), limit(7)));
  return docs(s).filter((x) => x.id !== S.u.uid).slice(0, 6);
}

function pickMentions(text, store) {
  const seen = {};
  return store.filter((m) => text.includes("@" + m.name) && !seen[m.uid] && (seen[m.uid] = 1)).slice(0, 3).map((m) => ({ uid: m.uid, name: m.name }));
}

async function notify(list, type, qid, titre) {
  for (const m of list) {
    try { await setDoc(doc(db, "notifications", m.uid, "items", type + "_" + qid + "_" + S.u.uid), { type, from: S.u.uid, fromName: S.p.displayName, qid, titre: titre.slice(0, 150), lu: false, creeLe: serverTimestamp() }); } catch (e) {}
  }
}

const hl = (t, m) => {
  let h = br(t);
  (m || []).forEach((x) => { h = h.split(esc("@" + x.name)).join('<span class="mn">' + esc("@" + x.name) + "</span>"); });
  return h;
};

function attachMentions(ta, store) {
  ta.insertAdjacentHTML("afterend", '<div class="sg"></div>');
  const box = ta.nextElementSibling;
  let tm;
  ta.addEventListener("input", () => {
    clearTimeout(tm);
    box.innerHTML = "";
    const v = ta.value, c = ta.selectionStart, i = v.lastIndexOf("@", c - 1);
    if (i < 0 || (i > 0 && !/\s/.test(v[i - 1])) || store.length >= 3) return;
    const t = v.slice(i + 1, c);
    if (!t.trim() || t.length > 25 || /\n/.test(t)) return;
    tm = setTimeout(async () => {
      try {
        const R = (await searchUsers(t)).filter((x) => !store.some((m) => m.uid === x.id));
        box.innerHTML = R.map((x) => `<button type="button" class="alt" data-p="${x.id}" data-nm="${esc(x.displayName)}">${esc(x.displayName)} · ${Y[x.year] || ""}</button>`).join(" ");
        box.querySelectorAll("button").forEach((b) => (b.onclick = () => {
          const name = b.dataset.nm;
          ta.value = v.slice(0, i) + "@" + name + " " + v.slice(c);
          store.push({ uid: b.dataset.p, name });
          box.innerHTML = "";
          ta.focus();
        }));
      } catch (e) {}
    }, 300);
  });
}

async function ensureSearch() {
  const id = S.u.uid, k = "nl_" + id;
  try {
    if (localStorage.getItem(k) || !S.p?.displayName) return;
    const r = doc(db, "publicProfiles", id), s = await getDoc(r);
    if (s.exists() && !s.data().nomLower) await updateDoc(r, { nomLower: S.p.displayName.toLowerCase() });
    localStorage.setItem(k, "1");
  } catch (e) {}
}

let COURS = null;
const FERR = { 429: "Tu as utilisé tes 3 générations d'aujourd'hui. Reviens demain, à partir de minuit (heure de Lomé).", 413: "Ton cours est trop long : découpe-le en plusieurs parties.", 400: "Le texte est trop court pour générer une fiche.", 401: "Reconnecte-toi puis réessaie.", 403: "Accès refusé." };
const ferr = (x) => FERR[x.status] || "Le service est très sollicité, réessaie dans quelques minutes.";

async function genere(texte, evite) {
  const tok = await auth.currentUser.getIdToken();
  const r = await fetch(FONCTION_URL, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok }, body: JSON.stringify({ texte, evite }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.erreur || "erreur"), { status: r.status });
  return j.fiche;
}

async function pdfText(file) {
  const P = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/";
  const pdfjs = await import(P + "pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = P + "pdf.worker.min.mjs";
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  let t = "";
  for (let i = 1; i <= Math.min(pdf.numPages, 40) && t.length <= 16000; i++) {
    const c = await (await pdf.getPage(i)).getTextContent();
    t += c.items.map((x) => x.str).join(" ") + "\n";
  }
  return t;
}

async function reviser() {
  show(`<div class="card"><h2>Réviser</h2><p>Colle ton cours ou choisis un PDF contenant du texte : ta fiche de révision et tes questions sont préparées pour toi. Tes fiches restent privées.</p><textarea id="tx" placeholder="Colle ici le texte de ton cours" maxlength="16000"></textarea><input id="pf" type="file" accept="application/pdf"><p id="m"></p><button id="gen">Générer ma fiche</button><p><small>N'envoie aucune information personnelle. Les fiches sont générées automatiquement et peuvent contenir des erreurs : vérifie avec ton cours.</small></p></div><div class="card"><h2>Mes fiches</h2><div id="l">Chargement…</div></div>`, 1);
  navBar();
  $("#pf").onchange = async () => {
    say("Lecture du PDF…", 1);
    try {
      const t = await pdfText($("#pf").files[0]);
      if (t.trim().length < 200) return say("Ce PDF ne contient pas de texte exploitable (PDF scanné ?). Colle le texte à la main.");
      $("#tx").value = t.trim().slice(0, 16000);
      t.length > 15000 ? say(FERR[413]) : say("PDF lu. Tu peux corriger le texte avant de générer.", 1);
    } catch (e) { say("Impossible de lire ce PDF. Colle le texte à la main."); }
  };
  $("#gen").onclick = async () => {
    const texte = $("#tx").value.trim();
    if (FONCTION_URL.startsWith("COLLE")) return say("La fonction n'est pas encore configurée (fichier fonction-config.js).");
    if (texte.length < 200) return say(FERR[400]);
    if (texte.length > 15000) return say(FERR[413]);
    $("#gen").disabled = true;
    say("Génération en cours… (jusqu'à 30 secondes)", 1);
    try {
      const f = await genere(texte, []);
      const r = await addDoc(collection(db, "fiches", S.u.uid, "items"), { ...f, creeLe: serverTimestamp(), best: 0, nb: f.qcm.length + f.vf.length });
      COURS = { fid: r.id, texte };
      location.hash = "#fiche/" + r.id;
    } catch (x) { say(ferr(x)); $("#gen").disabled = false; }
  };
  const col = collection(db, "fiches", S.u.uid, "items");
  try {
    const F = docs(await getDocs(query(col, orderBy("creeLe", "desc"), limit(30))));
    $("#l").innerHTML = F.map((f) => `<div class="item"><div><b>${esc(f.titre)}</b><br><small>${D(f.creeLe)} · meilleur score : ${f.best || 0}/${f.nb}</small></div><div class="row"><a class="btn" href="#fiche/${f.id}">Ouvrir</a><button class="alt" data-x="${f.id}">Supprimer</button></div></div>`).join("") || "<p>Aucune fiche pour le moment.</p>";
    document.querySelectorAll("[data-x]").forEach((b) => (b.onclick = async () => { if (confirm("Supprimer cette fiche ?")) { await deleteDoc(doc(col, b.dataset.x)); reviser(); } }));
  } catch (x) { $("#l").innerHTML = `<p class="err">${esc(x.code || x.message)}</p>`; }
}

async function fiche(fid) {
  show('<div class="card"><p>Chargement…</p></div>', 1);
  navBar();
  try {
    const ref = doc(db, "fiches", S.u.uid, "items", fid), s = await getDoc(ref);
    if (!s.exists()) { show('<div class="card"><p>Cette fiche n\'existe pas.</p><a class="btn" href="#reviser">Retour</a></div>', 1); navBar(); return; }
    const f = { id: fid, ...s.data() };
    show(`<div class="card"><h2>${esc(f.titre)}</h2><p>${br(f.resume)}</p><h3>Points clés</h3><ul>${f.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul><h3>Définitions</h3>${f.definitions.map((d) => `<p><b>${esc(d.terme)}</b> : ${esc(d.definition)}</p>`).join("")}</div><div class="card"><p>${f.nb} questions · meilleur score : ${f.best || 0}/${f.nb}</p><div class="row"><button id="go">Commencer le quiz</button><button class="alt" id="more">Générer d'autres questions</button><a class="btn" href="#reviser">Mes fiches</a></div><p id="m"></p></div>`, 1);
    navBar();
    $("#go").onclick = () => quiz(f, ref);
    $("#more").onclick = async () => {
      if (COURS?.fid !== fid) return alert("Pour générer d'autres questions, colle de nouveau ton cours dans l'onglet Réviser : il n'est pas conservé.");
      $("#more").disabled = true;
      say("Génération en cours…", 1);
      try {
        const n = await genere(COURS.texte, f.qcm.map((q) => q.question).concat(f.vf.map((v) => v.affirmation)));
        const qcm = f.qcm.concat(n.qcm).slice(-30), vf = f.vf.concat(n.vf).slice(-15);
        await updateDoc(ref, { qcm, vf, nb: qcm.length + vf.length });
        fiche(fid);
      } catch (x) { say(ferr(x)); $("#more").disabled = false; }
    };
  } catch (x) { show(`<div class="card"><p class="err">${esc(x.code || x.message)}</p></div>`, 1); navBar(); }
}

function quiz(f, ref) {
  const Q = [...f.qcm.map((q) => ({ t: q.question, c: q.choix, a: q.reponse, e: q.explication })), ...f.vf.map((v) => ({ t: v.affirmation, c: ["Vrai", "Faux"], a: v.vrai ? 0 : 1, e: v.explication }))];
  let i = 0, score = 0;
  const rec = [];
  const step = () => {
    if (i >= Q.length) return end();
    const q = Q[i];
    show(`<div class="card"><div class="bar"><div style="width:${Math.round((i / Q.length) * 100)}%"></div></div><small>Question ${i + 1} / ${Q.length}</small><h2>${esc(q.t)}</h2>${q.c.map((c, k) => `<label class="chk"><input type="radio" name="r" value="${k}"><span>${esc(c)}</span></label>`).join("")}<div id="fb"></div><button id="v" disabled>Valider</button></div>`, 1);
    navBar();
    document.querySelectorAll("[name=r]").forEach((r) => (r.onchange = () => ($("#v").disabled = false)));
    $("#v").onclick = () => {
      const k = Number(document.querySelector("[name=r]:checked").value), ok = k === q.a;
      if (ok) score++;
      rec.push({ q, k, ok });
      document.querySelectorAll("[name=r]").forEach((r) => (r.disabled = true));
      $("#fb").innerHTML = `<p class="${ok ? "ok" : "err"}">${ok ? "Bonne réponse !" : "Mauvaise réponse. Bonne réponse : " + esc(q.c[q.a])}</p><p>${esc(q.e || "")}</p>`;
      $("#v").textContent = i + 1 < Q.length ? "Suivant" : "Voir mon score";
      $("#v").onclick = () => { i++; step(); };
    };
  };
  const end = async () => {
    show(`<div class="card"><h2>Ton score : ${score} / ${Q.length}</h2><div class="row"><button id="again">Recommencer</button><a class="btn" href="#fiche/${ref.id}">Retour à la fiche</a></div>${rec.map((x, n) => `<div class="item"><div><b>${n + 1}. ${esc(x.q.t)}</b><br><span class="${x.ok ? "ok" : "err"}">${x.ok ? "✔ Correct" : "✘ Ta réponse : " + esc(x.q.c[x.k])}</span><br>Bonne réponse : ${esc(x.q.c[x.q.a])}<br><small>${esc(x.q.e || "")}</small></div></div>`).join("")}</div>`, 1);
    navBar();
    $("#again").onclick = () => quiz(f, ref);
    if (score > (f.best || 0)) { f.best = score; try { await updateDoc(ref, { best: score }); } catch (e) {} }
  };
  step();
}

function profil() {
  const p = S.p || {};
  show(`<div class="card"><h2>Mon profil</h2><p>Nom affiché : <b>${esc(p.displayName)}</b><br>Nom complet : ${esc(p.prenom)} ${esc(p.nom)}<br>E-mail : ${esc(S.u.email)}<br>${Y[p.year] || ""} · ${esc(p.filiere)}${S.admin ? "<br>Rôle : administrateur" : ""}</p><button id="o">Se déconnecter</button></div><div class="card"><h2>Notifications</h2><label class="chk"><input id="t1" type="checkbox" ${prefs().reponses ? "checked" : ""}><span>Réponses à mes questions</span></label><label class="chk"><input id="t2" type="checkbox" ${prefs().mentions ? "checked" : ""}><span>Mentions et invitations</span></label><p><small>Réglage enregistré sur cet appareil.</small></p></div><div class="card"><h2>Mes questions</h2><div id="l">Chargement…</div></div>`, 1);
  $("#o").onclick = () => signOut(auth);
  const sv = () => { localStorage.setItem("np", JSON.stringify({ reponses: $("#t1").checked, mentions: $("#t2").checked })); refreshBell(true); };
  $("#t1").onchange = sv; $("#t2").onchange = sv;
  navBar();
  list("#l", query(collection(db, "questions"), where("authorId", "==", S.u.uid)), true);
}

async function admin(tab = "pending") {
  const T = { pending: "En attente", authorized: "Autorisés", refused: "Refusés", reports: "Signalements" };
  show(`<div class="card"><h2>Administration</h2><div class="tabs">${Object.entries(T).map(([k, v]) => `<button class="${k === tab ? "" : "alt"}" data-t="${k}">${v}</button>`).join("")}</div><div id="l">Chargement…</div></div>`, 1);
  navBar();
  document.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => admin(b.dataset.t)));
  try {
    if (tab === "reports") return await reports();
    const s = await getDocs(query(collection(db, "users"), where("status", "==", tab)));
    const rows = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.creeLe?.seconds || 0) - (a.creeLe?.seconds || 0));
    const A = { pending: [["authorized", "Autoriser"], ["refused", "Refuser"]], authorized: [["pending", "Retirer l'accès"]], refused: [["pending", "Réexaminer"]] }[tab];
    $("#l").innerHTML = rows.length
      ? rows.map((r) => `<div class="item"><div><b>${esc(r.prenom)} ${esc(r.nom)}</b><br><small>${esc(r.email)} · ${r.creeLe ? new Date(r.creeLe.seconds * 1000).toLocaleDateString("fr-FR") : ""}</small></div><div class="row">${A.map(([st, t]) => `<button data-i="${r.id}" data-s="${st}">${t}</button>`).join("")}</div></div>`).join("")
      : "<p>Aucune personne.</p>";
    document.querySelectorAll("[data-i]").forEach((b) => (b.onclick = async () => {
      b.disabled = true;
      try { await updateDoc(doc(db, "users", b.dataset.i), { status: b.dataset.s, decideLe: serverTimestamp() }); admin(tab); }
      catch (x) { alert(msg(x)); b.disabled = false; }
    }));
  } catch (x) { $("#l").innerHTML = `<p class="err">${esc(x.code || x.message)}</p>`; }
}

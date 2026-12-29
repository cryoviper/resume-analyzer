import { pageText } from "./pdf-text.js";
import { analyze } from "./analyze.js?v=sections2";
import { SAMPLE_RESUME, SAMPLE_JOB } from "./samples.js";

const $ = (id) => document.getElementById(id);
const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs";
const WORKER = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";

// ---------- file reading ----------
let pdfjs;
let revision = 0;
async function readPdf(file, id) {
  if (!pdfjs) {
    pdfjs = await import(PDFJS);
    pdfjs.GlobalWorkerOptions.workerSrc = WORKER;
  }
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  try {
    const pages = [];
    const profiles = new Set();
    for (let i = 1; i <= doc.numPages; i++) {
      if (id !== revision) return null;
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      pages.push(pageText(content.items));
      // PDF link labels often say only "LinkedIn" or "GitHub".
      const annotations = await page.getAnnotations();
      for (const { url } of annotations) {
        const profile = url?.match(/^https?:\/\/(?:www\.)?(github\.com\/[\w-]+|linkedin\.com\/in\/[\w-]+)/i);
        if (profile) profiles.add(profile[1]);
      }
    }
    for (const link of profiles) if (!pages.some(page => page.includes(link))) pages.push(link);
    return { text: pages.join("\n\n"), pages: doc.numPages };
  } finally {
    await doc.destroy();
  }
}

async function loadFile(file) {
  const id = ++revision;
  if (!/\.(pdf|txt)$/i.test(file.name) && !["text/plain", "application/pdf"].includes(file.type)) {
    $("fileNote").textContent = "Choose a PDF or plain text (.txt) file.";
    return;
  }
  resetResults();
  const note = $("fileNote");
  if (file.size > 8 * 1024 * 1024) { note.textContent = "That file is over 8 MB. Try a smaller PDF."; return; }
  note.textContent = `Reading ${file.name}…`;
  try {
    if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
      const result = await readPdf(file, id);
      if (id !== revision || !result) return;
      const { text, pages } = result;
      if (text.trim().length < 50) {
        note.textContent = "This PDF has almost no selectable text (it may be a scanned image). Paste the text instead.";
        return;
      }
      $("resume").value = text.trim();
      note.textContent = `Read ${pages} page${pages > 1 ? "s" : ""} from ${file.name}. Check the text below looks right.`;
    } else {
      const text = (await file.text()).trim();
      if (id !== revision) return;
      $("resume").value = text;
      note.textContent = `Loaded ${file.name}.`;
    }
  } catch (err) {
    if (id !== revision) return;
    console.error(err);
    note.textContent = "Couldn't read that file. Paste your resume text instead.";
  }
}

$("file").addEventListener("change", (e) => { if (e.target.files[0]) loadFile(e.target.files[0]); e.target.value = ""; });
const drop = $("drop");
["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", (e) => { const f = e.dataTransfer.files[0]; if (f) loadFile(f); });
function resetResults() {
  $("results").hidden = true;
  $("err").textContent = "";
}
$("resume").oninput = () => { revision++; $("fileNote").textContent = ""; resetResults(); };
$("job").oninput = resetResults;
$("sample").addEventListener("click", () => { revision++; resetResults(); $("resume").value = SAMPLE_RESUME; $("fileNote").textContent = "Loaded a sample resume (a made-up person)."; });
$("sampleJob").addEventListener("click", () => { resetResults(); $("job").value = SAMPLE_JOB; });

// ---------- render ----------
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const chips = (list, cls = "") => { const d = el("div", "chips " + cls); list.forEach((s) => d.append(el("span", null, s))); return d; };

$("form").addEventListener("submit", (e) => {
  e.preventDefault();
  const resume = $("resume").value.trim();
  const job = $("job").value.trim();
  if (resume.length < 80) { $("err").textContent = "Add your resume first (paste the text or upload a PDF)."; $("resume").focus(); return; }
  $("err").textContent = "";
  render(analyze(resume, job), !!job);
  $("results").hidden = false;
  $("results").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
});

function render(r, hasJob) {
  // gauge
  $("scoreNum").textContent = r.score;
  $("gauge").setAttribute("aria-label", `Score ${r.score} out of 100`);
  requestAnimationFrame(() => ($("gaugeArc").style.strokeDasharray = `${(r.score / 100) * 314.2} 314.2`));
  const band = r.score >= 80 ? ["Strong", "Ready to send"] : r.score >= 60 ? ["Good", "A few fixes away"] : r.score >= 40 ? ["Needs work", "Worth an hour of edits"] : ["Weak", "Needs a rewrite"];
  $("scoreLabel").textContent = band[0];
  $("scoreHead").textContent = band[1];
  const unknownJob = hasJob && !r.jobSkills.length;
  hasJob = hasJob && !unknownJob;
  $("scoreSub").textContent = unknownJob
    ? "No recognized skills in this job description. Showing general resume feedback only."
    : hasJob
    ? `Matches ${r.matched.length} of ${r.jobSkills.length} skills in the job post.`
    : "Add a job description to see how well you match a specific role.";

  // breakdown
  const parts = $("parts");
  parts.replaceChildren(...r.parts.map((p) => {
    const li = el("li");
    const row = el("div", "row");
    row.append(el("span", null, p.label), el("span", null, `${Math.max(0, p.got)}/${p.max}`));
    const bar = el("div", "bar");
    const i = el("i");
    const pct = Math.max(0, p.got) / p.max;
    i.style.width = Math.max(2, pct * 100) + "%";
    i.className = pct >= 0.75 ? "" : pct >= 0.45 ? "mid" : "low";
    bar.append(i);
    li.append(row, bar, el("p", null, p.tip));
    return li;
  }));

  // skills
  const box = $("skillsBox");
  box.replaceChildren();
  const group = (title, list, cls, empty) => {
    const g = el("div", "sk-group");
    g.append(el("h4", null, `${title} (${list.length})`));
    g.append(list.length ? chips(list, cls) : el("p", "weak", empty));
    box.append(g);
  };
  if (hasJob) {
    group("Matched", r.matched, "ok", "No skills from the job post found yet.");
    group("Missing from your resume", r.missing, "miss", "You cover every skill we found in the job post.");
  }
  group("All skills found in your resume", r.skills, "", "We couldn't detect skills. Add a Skills section.");

  // sections
  const names = { contact: "Contact info", summary: "Summary (optional)", experience: "Experience", projects: "Projects", skills: "Skills", education: "Education" };
  $("sections").replaceChildren(...Object.entries(names).map(([k, label]) => {
    const li = el("li", r.sections[k] ? "y" : "n2");
    li.append(el("i", null, r.sections[k] ? "✓" : "?"), el("span", null, label));
    li.setAttribute("aria-label", label + (r.sections[k] ? " detected" : " not detected"));
    return li;
  }));
  $("sectionNote").textContent = !r.sections.skills && r.skills.length
    ? "Skills were found in the text, but no separate skills heading was recognized. Check the extracted text above."
    : "A question mark means Fitcheck couldn’t identify that section. Check the extracted text before editing your résumé.";

  // writing
  const w = $("writing");
  w.replaceChildren();
  [["Words", r.words], ["Bullet points", r.bullets], ["Bullets with numbers", r.quantified], ["Start with a strong verb", r.startsWithVerb]].forEach(([k, v]) => {
    const d = el("div");
    d.append(el("dt", null, k), el("dd", null, String(v)));
    w.append(d);
  });
  const weak = $("weakBox");
  weak.replaceChildren();
  if (r.weak.length) {
    const p = el("p", "weak");
    p.append("Weak phrases found: ");
    r.weak.forEach((x, i) => { p.append(el("b", null, `"${x}"`)); if (i < r.weak.length - 1) p.append(", "); });
    weak.append(p);
  } else weak.append(el("p", "weak", "No weak filler phrases found."));

  // tips: the lowest-scoring parts first
  const tips = [...r.parts].filter((p) => p.got / p.max < 0.85).sort((a, b) => a.got / a.max - b.got / b.max).map((p) => p.tip);
  if (!r.contact.github && !r.contact.linkedin) tips.push("Link your GitHub or LinkedIn so recruiters can check your work.");
  if (!tips.length) tips.push("Looks solid. Tailor your summary to each job and keep it to one page.");
  $("tips").replaceChildren(...tips.slice(0, 5).map((t) => el("li", null, t)));
}


const example = document.getElementById('example');
function protectDraft() {
  example.hidden = Boolean($("resume").value || $("job").value);
}
example.onclick = () => {
  if ($("resume").value || $("job").value) return;
  $("sample").click();
  $("sampleJob").click();
  $("form").requestSubmit();
  protectDraft();
};
$("form").addEventListener("input", protectDraft);
$("form").addEventListener("click", protectDraft);
new MutationObserver(protectDraft).observe($("fileNote"), {childList:true});

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { analyze, findSkills, contactInfo, bullets } from "../js/analyze.js";

const RESUME = `Praveen Sinwar
praveen@example.com · +91 98765 43210 · github.com/cryoviper · linkedin.com/in/praveen

SUMMARY
Frontend developer who builds fast React apps.

EXPERIENCE
Founder & Web Developer, Xyron Studio (2025 – present)
- Built 10+ client websites with React, Tailwind CSS and Vite
- Reduced page load time by 40% by lazy loading images
- Responsible for client calls

PROJECTS
- Developed a URL shortener API in Node.js and Express with SQLite and 11 tests
- Shipped a streaming AI chat UI used by 200 users

SKILLS
JavaScript, TypeScript, React, Next.js, Node.js, Git, Docker

EDUCATION
BCA, MDSU Ajmer`;

const JOB = "We need a React developer with TypeScript, Next.js, GraphQL, testing with Jest, CI/CD and good communication.";

describe("findSkills", () => {
  test("matches aliases and punctuation-heavy names", () => {
    const s = findSkills("Worked with reactjs, Next.js, C++, ci/cd pipelines and Tailwind");
    for (const k of ["React", "Next.js", "C++", "CI/CD", "Tailwind CSS"]) assert.ok(s.has(k), k);
  });
  test("does not confuse JavaScript with Java", () => {
    assert.equal(findSkills("JavaScript developer").has("Java"), false);
    assert.equal(findSkills("Java and JavaScript").has("Java"), true);
  });
  test("ignores the common word 'go'", () => {
    assert.equal(findSkills("ready to go live").has("Go"), false);
    assert.equal(findSkills("services written in Golang").has("Go"), true);
  });
});

test("contactInfo finds email, phone and links", () => {
  const c = contactInfo(RESUME);
  assert.equal(c.email, "praveen@example.com");
  assert.ok(c.phone);
  assert.ok(c.github && c.linkedin);
});

test("bullets strips markers", () => {
  assert.deepEqual(bullets("- one thing here\n• two\nplain line"), ["one thing here", "two"]);
});

describe("analyze", () => {
  const r = analyze(RESUME, JOB);
  test("finds matched and missing job skills", () => {
    for (const k of ["React", "TypeScript", "Next.js"]) assert.ok(r.matched.includes(k), k);
    for (const k of ["GraphQL", "Jest", "CI/CD"]) assert.ok(r.missing.includes(k), k);
  });
  test("detects sections and weak phrases", () => {
    assert.ok(r.sections.experience && r.sections.education && r.sections.skills && r.sections.projects);
    assert.ok(r.weak.includes("responsible for"));
  });
  test("counts quantified bullets", () => {
    assert.ok(r.quantified >= 3);
  });
  test("score is between 0 and 100 and parts add up", () => {
    assert.ok(r.score > 0 && r.score <= 100);
    assert.equal(r.parts.reduce((a, p) => a + p.max, 0), 100);
  });
  test("works without a job description", () => {
    const x = analyze(RESUME);
    assert.equal(x.jobSkills.length, 0);
    assert.equal(x.parts.reduce((a, p) => a + p.max, 0), 75);
    assert.ok(x.score > 0 && x.score <= 100);
  });
  test("handles empty input", () => {
    const x = analyze("");
    assert.equal(x.score >= 0, true);
    assert.equal(x.words, 0);
  });
});

test("'Tailwind CSS' alone does not count as CSS", () => {
  assert.equal(findSkills("Nice to have: Tailwind CSS").has("CSS"), false);
  assert.equal(findSkills("HTML, CSS and Tailwind CSS").has("CSS"), true);
});

import { pageText } from "../js/pdf-text.js";

test("PDF fragments rejoin words and baseline changes restore headings", () => {
  const item = (str,x,y) => ({str, transform:[10,0,0,10,x,y], height:10, width:str.length*5});
  const text = pageText([item("Technical",0,30), item("Ski",48,30), item("lls",63,30),
    item("React",0,18), item("Education",100,18)]);
  assert.equal(text,"Technical Skills\nReact\nEducation");
  assert.ok(analyze(text).sections.skills);
});

test("common formatted headings and inline content receive full section credit", () => {
  const text = `me@example.com
Professional Summary:
Developer
01. WORK EXPERIENCE — Intern
Selected Projects: Library
T E C H N I C A L   S K I L L S
React, SQL
EDUCATION University of Rajasthan`;
  const r = analyze(text);
  assert.ok(Object.values(r.sections).every(Boolean));
  assert.equal(r.parts.find(p => p.label === "Sections").got,25);
});

test("skill keywords in prose do not invent sections", () => {
  const r = analyze("I have experience building projects in React and Python. Strong SQL skills.");
  assert.ok(r.skills.includes("React"));
  assert.ok(!r.sections.skills && !r.sections.projects && !r.sections.experience);
});

test("grouped skills and dash bullets from PDFs", () => {
  const r = analyze("Languages: Python, SQL\nFrameworks: Django, Flask\n– Built 10 apps");
  assert.ok(r.sections.skills);
  assert.equal(r.bullets,1);
  assert.equal(r.quantified,1);
});

test("handles heading decorations, zero-width characters and skill aliases", () => {
  const r = analyze("◆ Technical Skills & Tools: ReactJS\nAcademic Pro\u200bjects\nAcademic Qualifications\nInternships", "React");
  assert.ok(r.sections.education && r.sections.projects && r.sections.experience && r.sections.skills);
  assert.deepEqual(r.matched, ["React"]);
});

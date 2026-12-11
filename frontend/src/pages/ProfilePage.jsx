import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import '../styles/ProfilePage.css';
import api, { API_BASE_URL, TOKEN_STORAGE_KEY, extractErrorMessage } from '../api/client';
import { RESUME_SYNC_EVENT, useAuth } from '../context/AuthContext';
import {
  ProfileColorIcon,
  ResumeColorIcon,
  SettingsColorIcon,
  SparklesColorIcon,
} from '../components/ColoredIcons';

function buildAuthenticatedMediaUrl(rawPath) {
  if (!rawPath) return null;
  if (rawPath.startsWith('data:') || rawPath.startsWith('blob:')) return rawPath;
  const base = (API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
  const full = rawPath.startsWith('http')
    ? rawPath
    : `${base}${rawPath.startsWith('/') ? '' : '/'}${rawPath}`;
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (!token) return full;
  const sep = full.includes('?') ? '&' : '?';
  return `${full}${sep}token=${encodeURIComponent(token)}`;
}

function normalizeUrl(raw) {
  if (!raw) return '';
  const trimmed = String(raw).trim();
  if (!trimmed) return '';
  return trimmed.startsWith('http://') || trimmed.startsWith('https://')
    ? trimmed
    : `https://${trimmed}`;
}

function detectSectionCategory(title = '') {
  const low = title.toLowerCase();
  if (low.includes('educat') || low.includes('academic') || low.includes('qualif')) return 'education';
  if (low.includes('project') || low.includes('open-source') || low.includes('open source')) return 'projects';
  if (low.includes('certif') || low.includes('license') || low.includes('course')) return 'certifications';
  if (low.includes('experien') || low.includes('intern') || low.includes('work') || low.includes('employ')) return 'experience';
  return 'general';
}

function createEmptyEntry(category) {
  if (category === 'education') {
    return { degree: '', institution: '', location: '', year: '', score: '', link: '' };
  }
  if (category === 'projects') {
    return { name: '', link: '', tech_stack_text: '', description: '' };
  }
  if (category === 'certifications') {
    return { name: '', issuer: '', year: '', link: '' };
  }
  if (category === 'experience') {
    return { role: '', company: '', location: '', duration: '', link: '', description: '' };
  }
  return { title: '', subtitle: '', year: '', link: '', description: '' };
}

function parseContentToEditableEntries(sectionTitle, sectionContent) {
  const category = detectSectionCategory(sectionTitle);
  if (!sectionContent) return [createEmptyEntry(category)];

  if (typeof sectionContent === 'string') {
    const base = createEmptyEntry(category);
    return [{ ...base, title: sectionTitle, name: sectionTitle, degree: sectionTitle, role: sectionTitle, description: sectionContent }];
  }

  if (sectionContent.text && !Array.isArray(sectionContent.items)) {
    const base = createEmptyEntry(category);
    return [{ ...base, title: sectionTitle, name: sectionTitle, degree: sectionTitle, role: sectionTitle, description: String(sectionContent.text) }];
  }

  const rawItems = Array.isArray(sectionContent.items) ? sectionContent.items : [];
  if (rawItems.length === 0) return [createEmptyEntry(category)];

  return rawItems.map((item) => {
    if (typeof item === 'string') {
      const base = createEmptyEntry(category);
      return { ...base, title: item, name: item, degree: item, role: item, description: '' };
    }
    const obj = item && typeof item === 'object' ? item : {};
    const techArray = Array.isArray(obj.tech_stack)
      ? obj.tech_stack
      : typeof obj.tech_stack === 'string'
      ? obj.tech_stack.split(',').map((t) => t.trim()).filter(Boolean)
      : [];
    const highlightsText = Array.isArray(obj.highlights)
      ? obj.highlights.filter(Boolean).join('\n')
      : obj.description || obj.summary || '';

    if (category === 'education') {
      return {
        degree: obj.degree || obj.title || obj.name || '',
        institution: obj.institution || obj.company || obj.organization || '',
        location: obj.location || '',
        year: obj.year || obj.duration || obj.date || '',
        score: obj.score || obj.cgpa || obj.gpa || '',
        link: obj.link || obj.url || '',
      };
    }
    if (category === 'projects') {
      return {
        name: obj.name || obj.title || '',
        link: obj.link || obj.url || '',
        tech_stack_text: techArray.join(', '),
        description: highlightsText,
      };
    }
    if (category === 'certifications') {
      return {
        name: obj.name || obj.title || '',
        issuer: obj.issuer || obj.institution || obj.company || obj.organization || '',
        year: obj.year || obj.date || obj.duration || '',
        link: obj.link || obj.url || '',
      };
    }
    if (category === 'experience') {
      return {
        role: obj.role || obj.title || obj.name || '',
        company: obj.company || obj.organization || obj.institution || '',
        location: obj.location || '',
        duration: obj.duration || obj.year || obj.date || '',
        link: obj.link || obj.url || '',
        description: highlightsText,
      };
    }
    return {
      title: obj.title || obj.name || obj.role || obj.degree || '',
      subtitle: obj.subtitle || obj.institution || obj.company || obj.issuer || '',
      year: obj.year || obj.duration || obj.date || '',
      link: obj.link || obj.url || '',
      description: highlightsText,
    };
  });
}

function serializeEditableEntriesToPayload(sectionTitle, entries) {
  const category = detectSectionCategory(sectionTitle);

  const items = entries
    .map((entry) => {
      if (category === 'education') {
        if (!entry.degree?.trim() && !entry.institution?.trim()) return null;
        return {
          degree: entry.degree.trim(),
          institution: entry.institution.trim(),
          location: entry.location.trim(),
          year: entry.year.trim(),
          score: entry.score.trim(),
          link: entry.link.trim(),
        };
      }
      if (category === 'projects') {
        if (!entry.name?.trim() && !entry.description?.trim()) return null;
        const techList = (entry.tech_stack_text || '')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);
        return {
          name: entry.name.trim(),
          link: entry.link.trim(),
          tech_stack: techList,
          description: entry.description.trim(),
        };
      }
      if (category === 'certifications') {
        if (!entry.name?.trim() && !entry.issuer?.trim()) return null;
        return {
          name: entry.name.trim(),
          issuer: entry.issuer.trim(),
          year: entry.year.trim(),
          link: entry.link.trim(),
        };
      }
      if (category === 'experience') {
        if (!entry.role?.trim() && !entry.company?.trim()) return null;
        const lines = (entry.description || '')
          .split('\n')
          .map((l) => l.replace(/^[•\-*]\s*/, '').trim())
          .filter(Boolean);
        return {
          role: entry.role.trim(),
          company: entry.company.trim(),
          location: entry.location.trim(),
          duration: entry.duration.trim(),
          link: entry.link.trim(),
          description: entry.description.trim(),
          highlights: lines,
        };
      }
      if (!entry.title?.trim() && !entry.description?.trim()) return null;
      return {
        title: entry.title.trim(),
        subtitle: entry.subtitle.trim(),
        year: entry.year.trim(),
        link: entry.link.trim(),
        description: entry.description.trim(),
      };
    })
    .filter(Boolean);

  return { items };
}

function StructuredSectionBody({ sectionContent }) {
  if (!sectionContent) return null;
  if (typeof sectionContent === 'string') {
    return (
      <p className="text-xs text-slate-700 font-medium leading-relaxed whitespace-pre-line">
        {sectionContent}
      </p>
    );
  }
  if (sectionContent.text && !Array.isArray(sectionContent.items)) {
    return (
      <p className="text-xs text-slate-700 font-medium leading-relaxed whitespace-pre-line">
        {String(sectionContent.text)}
      </p>
    );
  }
  const items = Array.isArray(sectionContent.items) ? sectionContent.items : [];
  if (items.length === 0) return null;

  return (
    <div className="space-y-3 pt-1">
      {items.map((item, idx) => {
        if (typeof item === 'string') {
          return (
            <div
              key={idx}
              className="flex items-start gap-2.5 text-xs font-semibold text-slate-800 leading-relaxed"
            >
              <span className="text-blue-600 font-extrabold mt-0.5">•</span>
              <span>{item}</span>
            </div>
          );
        }

        if (item && typeof item === 'object') {
          const title =
            item.degree ||
            item.name ||
            item.role ||
            item.title ||
            item.institution ||
            `Entry ${idx + 1}`;
          const org =
            item.institution ||
            item.company ||
            item.issuer ||
            item.subtitle ||
            item.organization ||
            '';
          const timeframe = item.year || item.duration || item.date || '';
          const scoreBadge = item.score || item.cgpa || item.gpa || '';
          const locationText = item.location || '';
          const linkUrl = normalizeUrl(item.link || item.url || '');
          const techList = Array.isArray(item.tech_stack)
            ? item.tech_stack
            : typeof item.tech_stack === 'string'
            ? item.tech_stack.split(',').map((t) => t.trim()).filter(Boolean)
            : [];
          const highlights = Array.isArray(item.highlights)
            ? item.highlights.filter(Boolean)
            : [];
          const description = item.description || item.summary || '';

          return (
            <div key={idx} className="prof-entry-card rounded-2xl p-4 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-extrabold text-slate-950">{String(title)}</h4>
                    {linkUrl && (
                      <a
                        href={linkUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-0.5 rounded-full bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[10px] font-extrabold text-blue-700 transition"
                      >
                        View Link ↗
                      </a>
                    )}
                  </div>
                  {org && String(org) !== String(title) && (
                    <div className="text-xs font-bold text-blue-800">
                      {String(org)}
                      {locationText ? ` • ${locationText}` : ''}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {scoreBadge && (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50/95 border border-emerald-200 text-[11px] font-extrabold text-emerald-800">
                      {String(scoreBadge)}
                    </span>
                  )}
                  {timeframe && (
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100/90 border border-slate-200/80 text-[11px] font-bold text-slate-700">
                      {String(timeframe)}
                    </span>
                  )}
                </div>
              </div>

              {techList.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {techList.map((tech, tIdx) => (
                    <span
                      key={`${tech}-${tIdx}`}
                      className="px-2.5 py-0.5 rounded-full bg-blue-50/85 border border-blue-200/80 text-[10px] font-extrabold text-blue-800"
                    >
                      {tech}
                    </span>
                  ))}
                </div>
              )}

              {description && (
                <p className="text-xs text-slate-700 font-medium leading-relaxed whitespace-pre-line">
                  {String(description)}
                </p>
              )}

              {highlights.length > 0 && !description && (
                <ul className="space-y-1 text-xs text-slate-700 font-medium leading-relaxed">
                  {highlights.map((hl, hIdx) => (
                    <li key={hIdx} className="flex items-start gap-2">
                      <span className="text-blue-600 font-extrabold mt-0.5">•</span>
                      <span>{String(hl)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        }
        return null;
      })}
    </div>
  );
}

function StructuredSectionEditor({
  sectionTitle,
  onTitleChange,
  entries,
  onEntriesChange,
  onSave,
  onCancel,
  saving = false,
  saveLabel = 'Save Section',
}) {
  const category = detectSectionCategory(sectionTitle);

  const updateEntryField = (idx, field, val) => {
    onEntriesChange(
      entries.map((item, i) => (i === idx ? { ...item, [field]: val } : item))
    );
  };

  const addEntry = () => {
    onEntriesChange([...entries, createEmptyEntry(category)]);
  };

  const removeEntry = (idx) => {
    if (entries.length <= 1) {
      onEntriesChange([createEmptyEntry(category)]);
      return;
    }
    onEntriesChange(entries.filter((_, i) => i !== idx));
  };

  const addButtonLabel =
    category === 'education'
      ? '+ Add Degree / School'
      : category === 'projects'
      ? '+ Add Project'
      : category === 'certifications'
      ? '+ Add Certification'
      : category === 'experience'
      ? '+ Add Role'
      : '+ Add Entry';

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
        <div>
          <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
            Section Heading
          </label>
          <input
            type="text"
            required
            value={sectionTitle}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="e.g., Education, Projects, Certifications, Experience"
            className="prof-input"
          />
        </div>

        <div className="flex sm:justify-end">
          <button
            type="button"
            onClick={addEntry}
            className="ws-pill-btn px-3.5 py-2 rounded-xl text-xs font-extrabold text-blue-800 cursor-pointer"
          >
            {addButtonLabel}
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {entries.map((entry, idx) => (
          <div
            key={idx}
            className="p-4 rounded-2xl bg-white/80 border border-white space-y-3 shadow-2xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200/60 pb-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-800">
                Entry #{idx + 1}
              </span>
              {entries.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeEntry(idx)}
                  className="text-[11px] font-extrabold text-rose-600 hover:underline cursor-pointer"
                >
                  Remove Entry
                </button>
              )}
            </div>

            {category === 'education' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Degree / Course *
                  </label>
                  <input
                    type="text"
                    required
                    value={entry.degree}
                    onChange={(e) => updateEntryField(idx, 'degree', e.target.value)}
                    placeholder="e.g., B.Tech Artificial Intelligence"
                    className="prof-input"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Institution / College *
                  </label>
                  <input
                    type="text"
                    required
                    value={entry.institution}
                    onChange={(e) => updateEntryField(idx, 'institution', e.target.value)}
                    placeholder="e.g., Prakasam Engineering College"
                    className="prof-input"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Duration / Year
                  </label>
                  <input
                    type="text"
                    value={entry.year}
                    onChange={(e) => updateEntryField(idx, 'year', e.target.value)}
                    placeholder="e.g., Dec 2021 - Apr 2025"
                    className="prof-input"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    CGPA / Percentage
                  </label>
                  <input
                    type="text"
                    value={entry.score}
                    onChange={(e) => updateEntryField(idx, 'score', e.target.value)}
                    placeholder="e.g., CGPA: 7.51"
                    className="prof-input"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    City / Location
                  </label>
                  <input
                    type="text"
                    value={entry.location}
                    onChange={(e) => updateEntryField(idx, 'location', e.target.value)}
                    placeholder="e.g., Nellore, AP"
                    className="prof-input"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Institution / Transcript Link <span className="text-slate-400">(Optional)</span>
                  </label>
                  <input
                    type="url"
                    value={entry.link}
                    onChange={(e) => updateEntryField(idx, 'link', e.target.value)}
                    placeholder="https://..."
                    className="prof-input"
                  />
                </div>
              </div>
            )}

            {category === 'projects' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Project Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={entry.name}
                      onChange={(e) => updateEntryField(idx, 'name', e.target.value)}
                      placeholder="e.g., Task Buddy"
                      className="prof-input"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Live Demo / GitHub Link <span className="text-slate-400">(Optional)</span>
                    </label>
                    <input
                      type="url"
                      value={entry.link}
                      onChange={(e) => updateEntryField(idx, 'link', e.target.value)}
                      placeholder="https://github.com/username/project"
                      className="prof-input"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Technology Stack <span className="text-slate-500">(Comma-separated)</span>
                  </label>
                  <input
                    type="text"
                    value={entry.tech_stack_text}
                    onChange={(e) => updateEntryField(idx, 'tech_stack_text', e.target.value)}
                    placeholder="e.g., React, Vite, HTML5, CSS3, JavaScript (ES6+)"
                    className="prof-input"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Project Description & Key Features *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={entry.description}
                    onChange={(e) => updateEntryField(idx, 'description', e.target.value)}
                    placeholder="Describe architecture, features built, and impact..."
                    className="prof-input resize-none"
                  />
                </div>
              </div>
            )}

            {category === 'certifications' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Certification / Internship Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={entry.name}
                    onChange={(e) => updateEntryField(idx, 'name', e.target.value)}
                    placeholder="e.g., Full Stack Java 6 Weeks Long-Term Internship"
                    className="prof-input"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Issuing Organization
                  </label>
                  <input
                    type="text"
                    value={entry.issuer}
                    onChange={(e) => updateEntryField(idx, 'issuer', e.target.value)}
                    placeholder="e.g., ExcelR / Brain O Vision"
                    className="prof-input"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Year / Date
                  </label>
                  <input
                    type="text"
                    value={entry.year}
                    onChange={(e) => updateEntryField(idx, 'year', e.target.value)}
                    placeholder="e.g., 2024"
                    className="prof-input"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Certificate Verification Link <span className="text-slate-400">(Optional)</span>
                  </label>
                  <input
                    type="url"
                    value={entry.link}
                    onChange={(e) => updateEntryField(idx, 'link', e.target.value)}
                    placeholder="https://credential-url..."
                    className="prof-input"
                  />
                </div>
              </div>
            )}

            {category === 'experience' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Job / Internship Role *
                    </label>
                    <input
                      type="text"
                      required
                      value={entry.role}
                      onChange={(e) => updateEntryField(idx, 'role', e.target.value)}
                      placeholder="e.g., Full-Stack Developer Intern"
                      className="prof-input"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Company / Organization *
                    </label>
                    <input
                      type="text"
                      required
                      value={entry.company}
                      onChange={(e) => updateEntryField(idx, 'company', e.target.value)}
                      placeholder="e.g., Infosys Springboard"
                      className="prof-input"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Duration
                    </label>
                    <input
                      type="text"
                      value={entry.duration}
                      onChange={(e) => updateEntryField(idx, 'duration', e.target.value)}
                      placeholder="e.g., Jan 2025 - Apr 2025"
                      className="prof-input"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Company / Work Link <span className="text-slate-400">(Optional)</span>
                    </label>
                    <input
                      type="url"
                      value={entry.link}
                      onChange={(e) => updateEntryField(idx, 'link', e.target.value)}
                      placeholder="https://..."
                      className="prof-input"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Key Responsibilities & Achievements
                  </label>
                  <textarea
                    rows={3}
                    value={entry.description}
                    onChange={(e) => updateEntryField(idx, 'description', e.target.value)}
                    placeholder="Describe your contributions and measurable outcomes..."
                    className="prof-input resize-none"
                  />
                </div>
              </div>
            )}

            {category === 'general' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Title / Achievement *
                    </label>
                    <input
                      type="text"
                      required
                      value={entry.title}
                      onChange={(e) => updateEntryField(idx, 'title', e.target.value)}
                      placeholder="e.g., Hackathon Finalist"
                      className="prof-input"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Organization / Year
                    </label>
                    <input
                      type="text"
                      value={entry.subtitle}
                      onChange={(e) => updateEntryField(idx, 'subtitle', e.target.value)}
                      placeholder="e.g., Smart India Hackathon 2024"
                      className="prof-input"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Reference Link <span className="text-slate-400">(Optional)</span>
                    </label>
                    <input
                      type="url"
                      value={entry.link}
                      onChange={(e) => updateEntryField(idx, 'link', e.target.value)}
                      placeholder="https://..."
                      className="prof-input"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Details
                  </label>
                  <textarea
                    rows={2}
                    value={entry.description}
                    onChange={(e) => updateEntryField(idx, 'description', e.target.value)}
                    placeholder="Add details..."
                    className="prof-input resize-none"
                  />
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="ws-pill-btn px-4 py-2 rounded-xl text-xs font-extrabold text-slate-700 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={onSave}
          className="ws-btn-primary px-5 py-2 rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-50"
        >
          {saving ? 'Saving...' : saveLabel}
        </button>
      </div>
    </div>
  );
}

function ProfileCompletionRing({ percentage = 15 }) {
  const clamped = Math.max(0, Math.min(100, Number(percentage) || 0));
  const size = 112;
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative w-28 h-28 flex items-center justify-center shrink-0">
      <svg width={size} height={size} className="-rotate-90 drop-shadow-xs">
        <defs>
          <linearGradient id="prof-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1D4ED8" />
            <stop offset="50%" stopColor="#0EA5E9" />
            <stop offset="100%" stopColor="#7C3AED" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255, 255, 255, 0.72)"
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="url(#prof-ring-grad)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: dashOffset }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xl font-extrabold bg-gradient-to-r from-blue-800 via-sky-600 to-violet-700 bg-clip-text text-transparent">
          {clamped}%
        </span>
        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
          Complete
        </span>
      </div>
    </div>
  );
}

const sectionVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring', stiffness: 320, damping: 26 },
  },
};

export default function ProfilePage() {
  const { user, updateSessionUser } = useAuth();
  const fileInputRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [profileData, setProfileData] = useState(null);
  const [photoError, setPhotoError] = useState(false);

  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [removingPhoto, setRemovingPhoto] = useState(false);

  const [editingIdentity, setEditingIdentity] = useState(false);
  const [identityForm, setIdentityForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    location: '',
    linkedin_url: '',
    github_url: '',
    portfolio_url: '',
  });
  const [savingIdentity, setSavingIdentity] = useState(false);

  const [summaryForm, setSummaryForm] = useState({
    headline: '',
    target_role: '',
    location: '',
    summary: '',
  });
  const [savingSummary, setSavingSummary] = useState(false);

  const [newSkill, setNewSkill] = useState('');
  const [newSkillCategory, setNewSkillCategory] = useState('technical'); // 'technical' | 'soft'
  const [addingSkill, setAddingSkill] = useState(false);

  const [showAddSection, setShowAddSection] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState('Projects');
  const [newSectionEntries, setNewSectionEntries] = useState([createEmptyEntry('projects')]);
  const [savingNewSection, setSavingNewSection] = useState(false);

  const [editingSectionId, setEditingSectionId] = useState(null);
  const [editSectionTitle, setEditSectionTitle] = useState('');
  const [editSectionEntries, setEditSectionEntries] = useState([]);
  const [savingEditSection, setSavingEditSection] = useState(false);

  const [banner, setBanner] = useState({ type: '', text: '' });

  const scrollToElement = (elementId) => {
    const el = document.getElementById(elementId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const loadProfile = useCallback(async () => {
    try {
      const { data } = await api.get('/api/profile');
      setProfileData(data);
      setPhotoError(false);
      setSummaryForm({
        headline: data.headline || '',
        target_role: data.target_role || '',
        location: data.location || '',
        summary: data.summary || '',
      });
      const mi = data.main_identity || {};
      setIdentityForm({
        full_name: mi.full_name || data.user?.full_name || '',
        email: mi.email || data.user?.email || '',
        phone: mi.phone || data.user?.phone || '',
        location: data.location || '',
        linkedin_url: mi.linkedin_url || '',
        github_url: mi.github_url || '',
        portfolio_url: mi.portfolio_url || '',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to load profile details.'),
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile, user?.active_resume_id, user?.has_active_analyzed_resume]);

  useEffect(() => {
    const handleSync = () => loadProfile();
    window.addEventListener(RESUME_SYNC_EVENT, handleSync);
    return () => window.removeEventListener(RESUME_SYNC_EVENT, handleSync);
  }, [loadProfile]);

  const rawPhotoUrl = profileData?.profile_photo_url || user?.profile_photo_url;
  const avatarSrc = !photoError ? buildAuthenticatedMediaUrl(rawPhotoUrl) : null;

  const isMainProfile = profileData?.profile_mode === 'main';
  const mainIdentity = profileData?.main_identity || {};

  const displayName = isMainProfile
    ? mainIdentity.full_name || profileData?.user?.full_name || user?.full_name || 'Student'
    : profileData?.user?.full_name || user?.full_name || 'Student';
  const displayEmail = isMainProfile
    ? mainIdentity.email || profileData?.user?.email || user?.email || ''
    : profileData?.user?.email || user?.email || '';
  const displayPhone = isMainProfile
    ? mainIdentity.phone || profileData?.user?.phone || 'Not added yet'
    : profileData?.user?.phone || user?.phone || 'Not added yet';

  const linkedinUrl = normalizeUrl(mainIdentity.linkedin_url);
  const githubUrl = normalizeUrl(mainIdentity.github_url);
  const portfolioUrl = normalizeUrl(mainIdentity.portfolio_url);

  const completionPct = profileData?.completion_percentage ?? 15;

  const initials = displayName
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const allSkills = profileData?.skills || [];
  const softSkillsList = allSkills.filter(
    (s) =>
      s.is_soft_skill ||
      ['soft', 'soft skill', 'soft skills'].includes((s.category || '').toLowerCase())
  );
  const technicalSkillsList = allSkills.filter(
    (s) =>
      !s.is_soft_skill &&
      !['soft', 'soft skill', 'soft skills'].includes((s.category || '').toLowerCase())
  );

  const handlePhotoSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBanner({ type: '', text: '' });
    setUploadingPhoto(true);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await api.post('/api/profile/photo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (data?.user) {
        updateSessionUser(data.user);
      }
      await loadProfile();
      setBanner({
        type: 'success',
        text: data?.message || 'Profile photo updated across your profile and navigation bar!',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Failed to upload profile photo.'),
      });
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemovePhoto = async () => {
    setBanner({ type: '', text: '' });
    setRemovingPhoto(true);
    try {
      const { data } = await api.delete('/api/profile/photo');
      if (data?.user) {
        updateSessionUser(data.user);
      }
      await loadProfile();
      setBanner({
        type: 'success',
        text: data?.message || 'Profile photo removed.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to remove profile photo.'),
      });
    } finally {
      setRemovingPhoto(false);
    }
  };

  const handleSaveMainIdentity = async (e) => {
    e.preventDefault();
    setBanner({ type: '', text: '' });
    setSavingIdentity(true);
    try {
      const cleanLoc = identityForm.location.trim();
      const overridesPayload = {
        full_name: identityForm.full_name.trim() || displayName,
        email: identityForm.email.trim() || displayEmail,
        phone: identityForm.phone.trim(),
        linkedin_url: identityForm.linkedin_url.trim(),
        github_url: identityForm.github_url.trim(),
        portfolio_url: identityForm.portfolio_url.trim(),
      };
      const { data } = await api.put('/api/profile/summary', {
        location: cleanLoc || null,
        profile_overrides: overridesPayload,
      });
      setEditingIdentity(false);
      await loadProfile();
      setBanner({
        type: 'success',
        text:
          data?.message ||
          'Main Profile career identity & location saved separately (your registered login account remains unchanged).',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Failed to save career identity.'),
      });
    } finally {
      setSavingIdentity(false);
    }
  };

  const handleSaveSummary = async (e) => {
    e.preventDefault();
    setBanner({ type: '', text: '' });
    setSavingSummary(true);
    try {
      const cleanLoc = summaryForm.location.trim();
      const { data } = await api.put('/api/profile/summary', {
        headline: summaryForm.headline.trim() || null,
        target_role: summaryForm.target_role.trim() || null,
        location: cleanLoc || null,
        summary: summaryForm.summary.trim() || null,
      });
      setIdentityForm((p) => ({ ...p, location: cleanLoc }));
      setProfileData((prev) =>
        prev
          ? {
              ...prev,
              ...summaryForm,
              location: cleanLoc,
              completion_percentage: data.completion_percentage ?? prev.completion_percentage,
            }
          : prev
      );
      setBanner({
        type: 'success',
        text: data?.message || 'Career overview saved successfully.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Failed to save career overview.'),
      });
    } finally {
      setSavingSummary(false);
    }
  };

  const handleAddSkill = async (e) => {
    e.preventDefault();
    const clean = newSkill.trim();
    if (!clean || addingSkill) return;
    setAddingSkill(true);
    setBanner({ type: '', text: '' });
    try {
      const { data } = await api.post('/api/profile/skills', {
        skill_name: clean,
        category: newSkillCategory === 'soft' ? 'Soft Skill' : 'Technical',
      });
      setNewSkill('');
      await loadProfile();
      setBanner({
        type: 'success',
        text: data?.message || `Added '${clean}' to your profile.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to add skill.'),
      });
    } finally {
      setAddingSkill(false);
    }
  };

  const handleDeleteSkill = async (userSkillId) => {
    try {
      const { data } = await api.delete(`/api/profile/skills/${userSkillId}`);
      setProfileData((prev) =>
        prev
          ? {
              ...prev,
              completion_percentage: data.completion_percentage ?? prev.completion_percentage,
              skills: (prev.skills || []).filter((s) => s.user_skill_id !== userSkillId),
            }
          : prev
      );
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to remove skill.'),
      });
    }
  };

  const handleNewSectionTitleChange = (nextTitle) => {
    const prevCat = detectSectionCategory(newSectionTitle);
    const nextCat = detectSectionCategory(nextTitle);
    setNewSectionTitle(nextTitle);
    if (prevCat !== nextCat) {
      setNewSectionEntries([createEmptyEntry(nextCat)]);
    }
  };

  const handleCreateStructuredSection = async () => {
    const title = newSectionTitle.trim();
    if (!title) return;
    const payloadContent = serializeEditableEntriesToPayload(title, newSectionEntries);
    if (!payloadContent.items || payloadContent.items.length === 0) {
      setBanner({
        type: 'error',
        text: 'Please fill in at least one entry before saving this section.',
      });
      return;
    }

    setSavingNewSection(true);
    setBanner({ type: '', text: '' });
    try {
      const { data } = await api.post('/api/profile/sections', {
        section_title: title,
        section_content: payloadContent,
        display_order: (profileData?.sections?.length || 0) + 1,
      });
      setShowAddSection(false);
      setNewSectionTitle('Projects');
      setNewSectionEntries([createEmptyEntry('projects')]);
      await loadProfile();
      setBanner({
        type: 'success',
        text: data?.message || `Added '${title}' to your profile.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Unable to add section.'),
      });
    } finally {
      setSavingNewSection(false);
    }
  };

  const startEditSection = (sec) => {
    setEditingSectionId(sec.id);
    setEditSectionTitle(sec.section_title);
    setEditSectionEntries(parseContentToEditableEntries(sec.section_title, sec.section_content));
  };

  const handleSaveEditSection = async (sectionId) => {
    const title = editSectionTitle.trim();
    if (!title) return;
    const payloadContent = serializeEditableEntriesToPayload(title, editSectionEntries);
    if (!payloadContent.items || payloadContent.items.length === 0) {
      setBanner({
        type: 'error',
        text: 'Please provide at least one valid entry or delete the section.',
      });
      return;
    }

    setSavingEditSection(true);
    try {
      await api.put(`/api/profile/sections/${sectionId}`, {
        section_title: title,
        section_content: payloadContent,
      });
      setEditingSectionId(null);
      await loadProfile();
      setBanner({ type: 'success', text: `Updated '${title}' section.` });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Failed to update section.'),
      });
    } finally {
      setSavingEditSection(false);
    }
  };

  const handleDeleteSection = async (sectionId) => {
    try {
      const { data } = await api.delete(`/api/profile/sections/${sectionId}`);
      setProfileData((prev) =>
        prev
          ? {
              ...prev,
              completion_percentage: data.completion_percentage ?? prev.completion_percentage,
              sections: (prev.sections || []).filter((s) => s.id !== sectionId),
            }
          : prev
      );
      setBanner({ type: 'success', text: data?.message || 'Section removed.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: extractErrorMessage(err, 'Failed to remove section.'),
      });
    }
  };

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{ visible: { transition: { staggerChildren: 0.08 } } }}
      className="prof-scroll-root space-y-6 pb-16"
    >
      {/* FEEDBACK BANNER */}
      <AnimatePresence>
        {banner.text && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className={`px-4 py-3 rounded-2xl border text-xs font-extrabold flex items-center justify-between backdrop-blur-2xl ${
              banner.type === 'success'
                ? 'bg-emerald-50/85 border-emerald-200 text-emerald-800'
                : 'bg-rose-50/85 border-rose-200 text-rose-800'
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner({ type: '', text: '' })}
              className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer"
            >
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================================================================
          EXECUTIVE LIQUID GLASS HERO CARD + RING PROGRESS METER
          ================================================================ */}
      <motion.section
        id="prof-identity"
        variants={sectionVariants}
        className="prof-glass-hero rounded-[2.2rem] p-6 sm:p-8 space-y-5 scroll-mt-24"
      >
        <div className="pointer-events-none absolute -top-20 -right-14 w-64 h-64 rounded-full bg-gradient-to-br from-sky-400/25 via-blue-500/15 to-violet-500/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-14 w-64 h-64 rounded-full bg-gradient-to-tr from-indigo-400/20 via-cyan-300/20 to-white/10 blur-3xl" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 min-w-0">
            <div className="flex flex-col items-center gap-2.5 shrink-0">
              <div className="prof-avatar-ring">
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt={displayName}
                    onError={() => setPhotoError(true)}
                    className="w-24 h-24 rounded-full object-cover bg-white"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-full bg-gradient-to-br from-blue-700 via-sky-600 to-violet-700 text-white text-2xl font-extrabold flex items-center justify-center">
                    {initials}
                  </div>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp"
                onChange={handlePhotoSelect}
                className="hidden"
              />

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1 rounded-full bg-white/85 hover:bg-white backdrop-blur-xl border border-white text-[11px] font-extrabold text-blue-700 shadow-2xs transition cursor-pointer disabled:opacity-50"
                >
                  {uploadingPhoto ? 'Uploading...' : avatarSrc ? 'Change Photo' : 'Upload Photo'}
                </button>

                {avatarSrc && (
                  <button
                    type="button"
                    disabled={removingPhoto}
                    onClick={handleRemovePhoto}
                    className="px-2.5 py-1 rounded-full bg-rose-50/85 hover:bg-rose-100 backdrop-blur-xl border border-rose-200 text-[11px] font-extrabold text-rose-700 transition cursor-pointer disabled:opacity-50"
                  >
                    {removingPhoto ? '...' : 'Delete'}
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/85 backdrop-blur-xl border border-white text-[11px] font-extrabold text-slate-900 shadow-2xs">
                  <ProfileColorIcon className="w-3.5 h-3.5" />
                  <span>{isMainProfile ? 'Main Career Profile' : 'Default Account Profile'}</span>
                </span>
                {profileData?.active_resume && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50/90 border border-emerald-200 text-[11px] font-extrabold text-emerald-800">
                    <ResumeColorIcon className="w-3.5 h-3.5" />
                    <span>Synced: {profileData.active_resume.resume_name}</span>
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight break-words">
                {displayName}
              </h1>

              {summaryForm.headline && (
                <p className="text-xs sm:text-sm font-bold text-blue-800">
                  {summaryForm.headline}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-slate-700">
                <span>📧 {displayEmail}</span>
                <span>📱 {displayPhone}</span>
                <span>📍 {summaryForm.location || 'Location not set'}</span>
              </div>

              {isMainProfile && (linkedinUrl || githubUrl || portfolioUrl) && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {linkedinUrl && (
                    <a
                      href={linkedinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1 rounded-full bg-blue-50/90 hover:bg-blue-100 border border-blue-200 text-[11px] font-extrabold text-blue-800 transition"
                    >
                      LinkedIn ↗
                    </a>
                  )}
                  {githubUrl && (
                    <a
                      href={githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-extrabold transition"
                    >
                      GitHub ↗
                    </a>
                  )}
                  {portfolioUrl && (
                    <a
                      href={portfolioUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1 rounded-full bg-violet-50/90 hover:bg-violet-100 border border-violet-200 text-[11px] font-extrabold text-violet-800 transition"
                    >
                      Portfolio ↗
                    </a>
                  )}
                </div>
              )}

              <div className="pt-1 flex flex-wrap items-center gap-2.5">
                {isMainProfile ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setIdentityForm((prev) => ({
                          ...prev,
                          location: summaryForm.location || prev.location || '',
                        }));
                        setEditingIdentity((prev) => !prev);
                      }}
                      className="ws-pill-btn px-3.5 py-1.5 rounded-full text-[11px] font-extrabold text-blue-800 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <SparklesColorIcon className="w-3.5 h-3.5" />
                      <span>
                        {editingIdentity
                          ? 'Close Identity & Location Editor'
                          : 'Edit Career Name / Email / Location / Links'}
                      </span>
                    </button>
                    <span
                      title="Your registered login account is stored separately in Settings"
                      className="text-[10px] font-semibold text-slate-500"
                    >
                      Login account: {profileData?.user?.email} (
                      <Link to="/settings" className="underline hover:text-blue-700">
                        Settings
                      </Link>
                      )
                    </span>
                  </>
                ) : (
                  <>
                    <Link
                      to="/settings"
                      className="ws-pill-btn px-3.5 py-1.5 rounded-full text-[11px] font-extrabold text-slate-800 inline-flex items-center gap-1.5"
                    >
                      <SettingsColorIcon className="w-3.5 h-3.5" />
                      <span>Edit Registered Name / Email / Phone</span>
                    </Link>
                    <Link
                      to="/resumes"
                      className="ws-btn-primary px-4 py-1.5 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1.5"
                    >
                      <span>Auto-Fill via Resume Analyzer →</span>
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="relative z-10 prof-ring-capsule rounded-[1.85rem] p-4 sm:p-5 flex items-center gap-4 w-full lg:w-auto shrink-0">
            <ProfileCompletionRing percentage={completionPct} />

            <div className="space-y-1 max-w-[175px]">
              <div className="text-xs font-extrabold text-slate-950">Profile Strength</div>
              <p className="text-[11px] font-medium text-slate-700 leading-snug">
                {completionPct >= 85
                  ? 'Executive-ready for top internship & job matches!'
                  : 'Add photo, target role, skills & sections to hit 100%.'}
              </p>
            </div>
          </div>
        </div>

        {/* Inline Separate Career Identity & Location Editor */}
        <AnimatePresence>
          {isMainProfile && editingIdentity && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              onSubmit={handleSaveMainIdentity}
              className="relative z-10 prof-inner-tile rounded-3xl p-5 space-y-4 overflow-hidden border-blue-200/80"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b border-white/80 pb-2.5">
                <div className="text-xs font-extrabold text-slate-950">
                  Edit Main Career Profile Identity, Location & Links
                </div>
                <span className="text-[11px] font-semibold text-blue-800">
                  Saved separately for resumes & applications • Registered login email stays untouched
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                    Resume / Career Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={identityForm.full_name}
                    onChange={(e) =>
                      setIdentityForm((p) => ({ ...p, full_name: e.target.value }))
                    }
                    className="prof-input"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                    Career Contact Email
                  </label>
                  <input
                    type="email"
                    required
                    value={identityForm.email}
                    onChange={(e) =>
                      setIdentityForm((p) => ({ ...p, email: e.target.value }))
                    }
                    className="prof-input"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                    Career Phone Number
                  </label>
                  <input
                    type="text"
                    value={identityForm.phone}
                    onChange={(e) =>
                      setIdentityForm((p) => ({ ...p, phone: e.target.value }))
                    }
                    placeholder="+91 8660490988"
                    className="prof-input"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                    Location
                  </label>
                  <input
                    type="text"
                    value={identityForm.location}
                    onChange={(e) =>
                      setIdentityForm((p) => ({ ...p, location: e.target.value }))
                    }
                    placeholder="e.g., Nellore, Andhra Pradesh / Remote"
                    className="prof-input"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                    LinkedIn URL <span className="text-slate-400">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={identityForm.linkedin_url}
                    onChange={(e) =>
                      setIdentityForm((p) => ({ ...p, linkedin_url: e.target.value }))
                    }
                    placeholder="https://linkedin.com/in/..."
                    className="prof-input"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                    GitHub URL <span className="text-slate-400">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={identityForm.github_url}
                    onChange={(e) =>
                      setIdentityForm((p) => ({ ...p, github_url: e.target.value }))
                    }
                    placeholder="https://github.com/..."
                    className="prof-input"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                    Portfolio URL <span className="text-slate-400">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={identityForm.portfolio_url}
                    onChange={(e) =>
                      setIdentityForm((p) => ({ ...p, portfolio_url: e.target.value }))
                    }
                    placeholder="https://yourportfolio.com"
                    className="prof-input"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingIdentity(false)}
                  className="ws-pill-btn px-4 py-2 rounded-xl text-xs font-extrabold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingIdentity}
                  className="ws-btn-primary px-5 py-2 rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {savingIdentity ? 'Saving...' : 'Save Career Identity & Location'}
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </motion.section>

      {/* ================================================================
          SMOOTH-SCROLL QUICK SECTION NAVIGATION BAR
          ================================================================ */}
      <motion.nav
        variants={sectionVariants}
        className="prof-jump-bar rounded-full px-3 py-2 flex items-center gap-1.5 overflow-x-auto"
      >
        <button
          type="button"
          onClick={() => scrollToElement('prof-identity')}
          className="px-3.5 py-1.5 rounded-full bg-white/80 hover:bg-white text-xs font-extrabold text-slate-800 hover:text-blue-700 transition shrink-0 cursor-pointer"
        >
          Identity
        </button>
        <button
          type="button"
          onClick={() => scrollToElement('prof-overview')}
          className="px-3.5 py-1.5 rounded-full bg-white/80 hover:bg-white text-xs font-extrabold text-slate-800 hover:text-blue-700 transition shrink-0 cursor-pointer"
        >
          Career Overview
        </button>
        <button
          type="button"
          onClick={() => scrollToElement('prof-skills')}
          className="px-3.5 py-1.5 rounded-full bg-white/80 hover:bg-white text-xs font-extrabold text-slate-800 hover:text-blue-700 transition shrink-0 cursor-pointer"
        >
          Technical ({technicalSkillsList.length}) & Soft Skills ({softSkillsList.length})
        </button>
        {(profileData?.sections || []).map((sec) => (
          <button
            key={sec.id}
            type="button"
            onClick={() => scrollToElement(`prof-sec-${sec.id}`)}
            className="px-3.5 py-1.5 rounded-full bg-white/80 hover:bg-white text-xs font-extrabold text-slate-800 hover:text-blue-700 transition shrink-0 cursor-pointer"
          >
            {sec.section_title}
          </button>
        ))}
      </motion.nav>

      {/* ================================================================
          MAIN GRID: CAREER SUMMARY + TECHNICAL/SOFT SKILLS & SECTIONS
          ================================================================ */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column (5 cols): Career Overview */}
        <motion.section
          id="prof-overview"
          variants={sectionVariants}
          className="lg:col-span-5 prof-glass-card rounded-[2rem] p-6 sm:p-7 space-y-4 h-fit scroll-mt-24"
        >
          <div className="flex items-center gap-2.5 pb-3 border-b border-white/80">
            <SparklesColorIcon className="w-5 h-5" />
            <div>
              <h2 className="text-base font-extrabold text-slate-950">Career Overview</h2>
              <p className="text-xs font-medium text-slate-600">
                Customize your headline, target role, location, and summary.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveSummary} className="space-y-3.5">
            <div>
              <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                Professional Headline
              </label>
              <input
                type="text"
                disabled={loading}
                value={summaryForm.headline}
                onChange={(e) =>
                  setSummaryForm((p) => ({ ...p, headline: e.target.value }))
                }
                placeholder="e.g., Front-End Developer | React & Python"
                className="prof-input"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                Target Role
              </label>
              <input
                type="text"
                disabled={loading}
                value={summaryForm.target_role}
                onChange={(e) =>
                  setSummaryForm((p) => ({ ...p, target_role: e.target.value }))
                }
                placeholder="e.g., Front-End Developer / Software Engineering Intern"
                className="prof-input"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                Location
              </label>
              <input
                type="text"
                disabled={loading}
                value={summaryForm.location}
                onChange={(e) =>
                  setSummaryForm((p) => ({ ...p, location: e.target.value }))
                }
                placeholder="e.g., Bengaluru, India / Remote"
                className="prof-input"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                About / Career Summary
              </label>
              <textarea
                rows={4}
                disabled={loading}
                value={summaryForm.summary}
                onChange={(e) =>
                  setSummaryForm((p) => ({ ...p, summary: e.target.value }))
                }
                placeholder="Write a crisp 2-3 sentence summary highlighting your strengths and goals..."
                className="prof-input resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={savingSummary || loading}
              className="ws-btn-primary w-full py-3 rounded-2xl text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {savingSummary ? 'Saving Overview...' : 'Save Career Overview'}
            </button>
          </form>
        </motion.section>

        {/* Right Column (7 cols): Technical & Soft Skills + Structured Profile Sections */}
        <div className="lg:col-span-7 space-y-6">
          {/* Technical & Soft Skills Card */}
          <motion.section
            id="prof-skills"
            variants={sectionVariants}
            className="prof-glass-card rounded-[2rem] p-6 sm:p-7 space-y-4 scroll-mt-24"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/80">
              <div>
                <h2 className="text-base font-extrabold text-slate-950">
                  Technical & Soft Skills ({allSkills.length})
                </h2>
                <p className="text-xs font-medium text-slate-600">
                  Technical skills power role matching; soft skills enrich your Resume Builder & Cover Letters.
                </p>
              </div>
            </div>

            <form onSubmit={handleAddSkill} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="flex items-center p-1 rounded-2xl bg-white/65 border border-white shrink-0">
                <button
                  type="button"
                  onClick={() => setNewSkillCategory('technical')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition cursor-pointer ${
                    newSkillCategory === 'technical'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-700 hover:bg-white/80'
                  }`}
                >
                  Technical
                </button>
                <button
                  type="button"
                  onClick={() => setNewSkillCategory('soft')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition cursor-pointer ${
                    newSkillCategory === 'soft'
                      ? 'bg-violet-600 text-white shadow-2xs'
                      : 'text-slate-700 hover:bg-white/80'
                  }`}
                >
                  Soft Skill
                </button>
              </div>

              <input
                type="text"
                value={newSkill}
                onChange={(e) => setNewSkill(e.target.value)}
                placeholder={
                  newSkillCategory === 'soft'
                    ? 'Add soft skill (e.g., Leadership, Communication, Problem Solving)...'
                    : 'Add technical skill (e.g., React, FastAPI, PostgreSQL)...'
                }
                className="prof-input flex-1"
              />
              <button
                type="submit"
                disabled={addingSkill || !newSkill.trim()}
                className="ws-btn-primary px-5 py-2.5 rounded-2xl text-xs font-extrabold shrink-0 cursor-pointer disabled:opacity-50"
              >
                {addingSkill ? 'Adding...' : '+ Add'}
              </button>
            </form>

            {loading ? (
              <div className="text-xs font-bold text-slate-500 py-4">Loading skills...</div>
            ) : (
              <div className="space-y-4 pt-1">
                {/* Technical Skills Group */}
                <div className="prof-inner-tile rounded-2xl p-4 space-y-2.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-blue-800">
                    Technical & Core Skills ({technicalSkillsList.length})
                  </div>
                  {technicalSkillsList.length === 0 ? (
                    <p className="text-[11px] text-slate-600">
                      No technical skills added yet. Add above or analyze a resume.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {technicalSkillsList.map((sk) => (
                        <span
                          key={sk.user_skill_id}
                          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/85 border border-white text-xs font-extrabold text-slate-900 shadow-2xs"
                        >
                          <span>{sk.name}</span>
                          {sk.is_verified && (
                            <span
                              title="Verified Skill"
                              className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-700 text-[10px] flex items-center justify-center"
                            >
                              ✓
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteSkill(sk.user_skill_id)}
                            title="Remove skill"
                            className="text-slate-400 hover:text-rose-600 text-xs font-bold cursor-pointer"
                          >
                            ✕
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Soft Skills Group */}
                <div className="prof-inner-tile rounded-2xl p-4 space-y-2.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-violet-800">
                    Soft Skills & Interpersonal Strengths ({softSkillsList.length})
                  </div>
                  {softSkillsList.length === 0 ? (
                    <p className="text-[11px] text-slate-600">
                      No soft skills added yet. Switch to <strong>Soft Skill</strong> above to add Leadership, Communication, Team Collaboration, or Problem Solving.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {softSkillsList.map((sk) => (
                        <span
                          key={sk.user_skill_id}
                          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-violet-50/90 border border-violet-200/90 text-xs font-extrabold text-violet-950 shadow-2xs"
                        >
                          <span>{sk.name}</span>
                          <button
                            type="button"
                            onClick={() => handleDeleteSkill(sk.user_skill_id)}
                            title="Remove soft skill"
                            className="text-violet-400 hover:text-rose-600 text-xs font-bold cursor-pointer"
                          >
                            ✕
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </motion.section>

          {/* Executive Structured Profile Sections Card */}
          <motion.section
            variants={sectionVariants}
            className="prof-glass-card rounded-[2rem] p-6 sm:p-7 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/80 gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-950">
                  Profile Sections ({profileData?.sections?.length || 0})
                </h2>
                <p className="text-xs font-medium text-slate-600">
                  Education, Projects (with live links & tech stack), Certifications & Experience.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowAddSection((prev) => !prev);
                  setNewSectionTitle('Projects');
                  setNewSectionEntries([createEmptyEntry('projects')]);
                }}
                className="ws-btn-primary px-4 py-2 rounded-full text-xs font-extrabold shrink-0 cursor-pointer"
              >
                {showAddSection ? 'Cancel' : '+ Add Section'}
              </button>
            </div>

            <AnimatePresence>
              {showAddSection && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="prof-inner-tile rounded-3xl p-4 sm:p-5 overflow-hidden border-blue-200"
                >
                  <div className="flex flex-wrap items-center gap-1.5 pb-3 mb-3 border-b border-white/80">
                    <span className="text-[11px] font-bold text-slate-600 mr-1">Quick Preset:</span>
                    {['Education', 'Projects', 'Certifications', 'Experience', 'Achievements'].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleNewSectionTitleChange(preset)}
                        className={`px-3 py-1 rounded-full text-[11px] font-extrabold transition cursor-pointer ${
                          newSectionTitle === preset
                            ? 'bg-blue-600 text-white'
                            : 'bg-white/80 text-slate-800 hover:bg-white'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  <StructuredSectionEditor
                    sectionTitle={newSectionTitle}
                    onTitleChange={handleNewSectionTitleChange}
                    entries={newSectionEntries}
                    onEntriesChange={setNewSectionEntries}
                    onSave={handleCreateStructuredSection}
                    onCancel={() => setShowAddSection(false)}
                    saving={savingNewSection}
                    saveLabel="Save New Section"
                  />
                </motion.div>
              )}
            </AnimatePresence>

            {(profileData?.sections || []).length === 0 ? (
              <div className="prof-inner-tile rounded-2xl p-6 text-center space-y-1.5">
                <div className="text-xs font-extrabold text-slate-800">No profile sections yet</div>
                <p className="text-[11px] text-slate-600">
                  Click <strong>+ Add Section</strong> above or analyze your resume to auto-populate Education, Projects, and Certifications.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {(profileData?.sections || []).map((sec) => (
                  <div
                    id={`prof-sec-${sec.id}`}
                    key={sec.id}
                    className="prof-inner-tile rounded-3xl p-4 sm:p-5 space-y-3 scroll-mt-24"
                  >
                    {editingSectionId === sec.id ? (
                      <StructuredSectionEditor
                        sectionTitle={editSectionTitle}
                        onTitleChange={setEditSectionTitle}
                        entries={editSectionEntries}
                        onEntriesChange={setEditSectionEntries}
                        onSave={() => handleSaveEditSection(sec.id)}
                        onCancel={() => setEditingSectionId(null)}
                        saving={savingEditSection}
                        saveLabel="Save Changes"
                      />
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/80">
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-extrabold text-slate-950">
                              {sec.section_title}
                            </h3>
                            <span className="px-2.5 py-0.5 rounded-full bg-blue-50/90 border border-blue-200 text-[10px] font-extrabold text-blue-700 capitalize">
                              {sec.section_source || 'custom'}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEditSection(sec)}
                              className="px-3 py-1 rounded-xl bg-white/85 hover:bg-blue-50 border border-white text-[11px] font-extrabold text-blue-700 cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSection(sec.id)}
                              className="px-3 py-1 rounded-xl bg-white/85 hover:bg-rose-50 border border-white text-[11px] font-extrabold text-rose-700 cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        </div>

                        <StructuredSectionBody sectionContent={sec.section_content} />
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </motion.section>
        </div>
      </div>
    </motion.div>
  );
}
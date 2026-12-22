'use client';

import { useEffect, useRef, useState, useImperativeHandle, forwardRef } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Heading1,
  Heading2,
  Heading3,
  Pilcrow,
  List,
  ListOrdered,
  Quote,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Link2,
  Image as ImageIcon,
  Film,
  Code2,
  Upload,
  Loader2,
  X,
  Check,
} from 'lucide-react';
import { uploadBlogMedia } from '@/services/blog.service';
import { toast } from 'sonner';

function escapeHtmlAttr(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const BlogRichTextEditor = forwardRef(function BlogRichTextEditor(
  { value = '', onChange, mediaOption = 'both', onMediaAssetAdded },
  ref
) {
  const editorRef = useRef(null);
  const savedRangeRef = useRef(null);
  const lastHtmlRef = useRef(value || '');

  const [sourceMode, setSourceMode] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('https://');
  const [linkText, setLinkText] = useState('');

  const [mediaModalType, setMediaModalType] = useState(null); // 'image' | 'video' | null
  const [mediaUrlInput, setMediaUrlInput] = useState('');
  const [mediaThumbInput, setMediaThumbInput] = useState('');
  const [mediaAltInput, setMediaAltInput] = useState('');
  const [mediaCaptionInput, setMediaCaptionInput] = useState('');
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Sync external initial value / edits only when DOM differs
  useEffect(() => {
    if (!sourceMode && editorRef.current && value !== lastHtmlRef.current) {
      editorRef.current.innerHTML = value || '<p></p>';
      lastHtmlRef.current = value || '';
    }
  }, [value, sourceMode]);

  const saveSelection = () => {
    const sel = typeof window !== 'undefined' ? window.getSelection() : null;
    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    const sel = typeof window !== 'undefined' ? window.getSelection() : null;
    if (sel && savedRangeRef.current) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    } else if (editorRef.current) {
      editorRef.current.focus();
    }
  };

  const emitChange = () => {
    if (!editorRef.current) return;
    const html = editorRef.current.innerHTML;
    lastHtmlRef.current = html;
    onChange?.(html);
  };

  const execCmd = (command, arg = null) => {
    if (sourceMode) return;
    editorRef.current?.focus();
    restoreSelection();
    document.execCommand(command, false, arg);
    saveSelection();
    emitChange();
  };

  const insertHtmlAtCursor = (htmlSnippet) => {
    if (sourceMode) {
      const updated = `${value || ''}\n${htmlSnippet}\n<p></p>`;
      lastHtmlRef.current = updated;
      onChange?.(updated);
      return;
    }

    editorRef.current?.focus();
    restoreSelection();
    const ok = document.execCommand('insertHTML', false, `${htmlSnippet}<p><br></p>`);
    if (!ok && editorRef.current) {
      editorRef.current.insertAdjacentHTML('beforeend', `${htmlSnippet}<p><br></p>`);
    }
    saveSelection();
    emitChange();
  };

  useImperativeHandle(ref, () => ({
    insertMediaItem(item) {
      if (!item?.cloudinaryUrl) return;
      if (item.mediaType === 'video') {
        const posterAttr = item.thumbnailUrl
          ? ` poster="${escapeHtmlAttr(item.thumbnailUrl)}"`
          : '';
        const captionHtml = item.caption
          ? `<figcaption>${escapeHtmlAttr(item.caption)}</figcaption>`
          : '';
        insertHtmlAtCursor(
          `<figure class="blog-media-figure"><video controls playsinline preload="metadata"${posterAttr}><source src="${escapeHtmlAttr(
            item.cloudinaryUrl
          )}" type="video/mp4" /></video>${captionHtml}</figure>`
        );
      } else {
        const captionHtml = item.caption
          ? `<figcaption>${escapeHtmlAttr(item.caption)}</figcaption>`
          : '';
        insertHtmlAtCursor(
          `<figure class="blog-media-figure"><img src="${escapeHtmlAttr(
            item.cloudinaryUrl
          )}" alt="${escapeHtmlAttr(
            item.altText || item.caption || 'Muskan Collection Couture'
          )}" />${captionHtml}</figure>`
        );
      }
      toast.success('Media inserted into article');
    },
  }));

  const handleOpenLinkModal = () => {
    saveSelection();
    const sel = typeof window !== 'undefined' ? window.getSelection() : null;
    setLinkText(sel ? sel.toString() : '');
    setLinkUrl('https://');
    setLinkModalOpen(true);
  };

  const handleInsertLink = (e) => {
    e.preventDefault();
    const cleanUrl = linkUrl.trim();
    if (!cleanUrl || cleanUrl === 'https://') {
      toast.error('Please enter a valid URL.');
      return;
    }
    const label = escapeHtmlAttr(linkText.trim() || cleanUrl);
    insertHtmlAtCursor(
      `<a href="${escapeHtmlAttr(cleanUrl)}" target="_blank" rel="noopener noreferrer">${label}</a>`
    );
    setLinkModalOpen(false);
    setLinkUrl('https://');
    setLinkText('');
  };

  const handleOpenMediaModal = (type) => {
    if (type === 'image' && mediaOption === 'video') {
      toast.error('Current Media Option is "Video Only". Switch to "Image Only" or "Both" to embed images.');
      return;
    }
    if (type === 'video' && mediaOption === 'image') {
      toast.error('Current Media Option is "Image Only". Switch to "Video Only" or "Both" to embed videos.');
      return;
    }
    saveSelection();
    setMediaModalType(type);
    setMediaUrlInput('');
    setMediaThumbInput('');
    setMediaAltInput('');
    setMediaCaptionInput('');
    setUploadProgress(0);
  };

  const handleDirectMediaUpload = async (file, isThumb = false) => {
    if (!file) return;
    try {
      setUploadingMedia(true);
      setUploadProgress(5);
      const uploaded = await uploadBlogMedia(file, {
        folder: 'muskancollection/blogs',
        onProgress: (p) => setUploadProgress(p),
      });

      if (isThumb) {
        setMediaThumbInput(uploaded.url);
        toast.success('Video cover thumbnail uploaded');
      } else {
        setMediaUrlInput(uploaded.url);
        onMediaAssetAdded?.({
          mediaType: uploaded.mediaType,
          cloudinaryUrl: uploaded.url,
          cloudinaryPublicId: uploaded.publicId,
          thumbnailUrl: mediaThumbInput || '',
          caption: mediaCaptionInput || '',
          altText: mediaAltInput || '',
        });
        toast.success(
          uploaded.mediaType === 'video' ? 'Video uploaded to Cloudinary' : 'Image uploaded to Cloudinary'
        );
      }
    } catch (err) {
      toast.error(err?.message || 'Upload failed');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleInsertMediaFromModal = (e) => {
    e.preventDefault();
    const cleanUrl = mediaUrlInput.trim();
    if (!cleanUrl) {
      toast.error('Please upload a file or provide a valid media URL.');
      return;
    }

    if (mediaModalType === 'video') {
      const posterAttr = mediaThumbInput.trim()
        ? ` poster="${escapeHtmlAttr(mediaThumbInput.trim())}"`
        : '';
      const captionHtml = mediaCaptionInput.trim()
        ? `<figcaption>${escapeHtmlAttr(mediaCaptionInput.trim())}</figcaption>`
        : '';
      insertHtmlAtCursor(
        `<figure class="blog-media-figure"><video controls playsinline preload="metadata"${posterAttr}><source src="${escapeHtmlAttr(
          cleanUrl
        )}" /></video>${captionHtml}</figure>`
      );
    } else {
      const captionHtml = mediaCaptionInput.trim()
        ? `<figcaption>${escapeHtmlAttr(mediaCaptionInput.trim())}</figcaption>`
        : '';
      insertHtmlAtCursor(
        `<figure class="blog-media-figure"><img src="${escapeHtmlAttr(cleanUrl)}" alt="${escapeHtmlAttr(
          mediaAltInput.trim() || mediaCaptionInput.trim() || 'Muskan Collection fashion image'
        )}" />${captionHtml}</figure>`
      );
    }

    setMediaModalType(null);
  };

  const toolbarBtnClass =
    'p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-heading)] hover:bg-[var(--surface-hover)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed';

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1 p-2.5 border-b border-[var(--border)] bg-[var(--surface-raised)]">
        <button
          type="button"
          title="Heading 1"
          onClick={() => execCmd('formatBlock', '<h1>')}
          disabled={sourceMode}
          className={toolbarBtnClass}
        >
          <Heading1 className="w-4 h-4" />
        </button>
        <button
          type="button"
          title="Heading 2"
          onClick={() => execCmd('formatBlock', '<h2>')}
          disabled={sourceMode}
          className={toolbarBtnClass}
        >
          <Heading2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          title="Heading 3"
          onClick={() => execCmd('formatBlock', '<h3>')}
          disabled={sourceMode}
          className={toolbarBtnClass}
        >
          <Heading3 className="w-4 h-4" />
        </button>
        <button
          type="button"
          title="Paragraph"
          onClick={() => execCmd('formatBlock', '<p>')}
          disabled={sourceMode}
          className={toolbarBtnClass}
        >
          <Pilcrow className="w-4 h-4" />
        </button>

        <span className="w-px h-5 bg-[var(--border)] mx-1" />

        <button
          type="button"
          title="Bold"
          onClick={() => execCmd('bold')}
          disabled={sourceMode}
          className={toolbarBtnClass}
        >
          <Bold className="w-4 h-4" />
        </button>
        <button
          type="button"
          title="Italic"
          onClick={() => execCmd('italic')}
          disabled={sourceMode}
          className={toolbarBtnClass}
        >
          <Italic className="w-4 h-4" />
        </button>
        <button
          type="button"
          title="Underline"
          onClick={() => execCmd('underline')}
          disabled={sourceMode}
          className={toolbarBtnClass}
        >
          <Underline className="w-4 h-4" />
        </button>
        <button
          type="button"
          title="Editorial Quote"
          onClick={() => execCmd('formatBlock', '<blockquote>')}
          disabled={sourceMode}
          className={toolbarBtnClass}
        >
          <Quote className="w-4 h-4" />
        </button>

        <span className="w-px h-5 bg-[var(--border)] mx-1" />

        <button
          type="button"
          title="Bullet List"
          onClick={() => execCmd('insertUnorderedList')}
          disabled={sourceMode}
          className={toolbarBtnClass}
        >
          <List className="w-4 h-4" />
        </button>
        <button
          type="button"
          title="Numbered List"
          onClick={() => execCmd('insertOrderedList')}
          disabled={sourceMode}
          className={toolbarBtnClass}
        >
          <ListOrdered className="w-4 h-4" />
        </button>

        <span className="w-px h-5 bg-[var(--border)] mx-1" />

        <button
          type="button"
          title="Align Left"
          onClick={() => execCmd('justifyLeft')}
          disabled={sourceMode}
          className={toolbarBtnClass}
        >
          <AlignLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          title="Align Center"
          onClick={() => execCmd('justifyCenter')}
          disabled={sourceMode}
          className={toolbarBtnClass}
        >
          <AlignCenter className="w-4 h-4" />
        </button>
        <button
          type="button"
          title="Align Right"
          onClick={() => execCmd('justifyRight')}
          disabled={sourceMode}
          className={toolbarBtnClass}
        >
          <AlignRight className="w-4 h-4" />
        </button>

        <span className="w-px h-5 bg-[var(--border)] mx-1" />

        <button
          type="button"
          title="Insert Hyperlink"
          onClick={handleOpenLinkModal}
          className={toolbarBtnClass}
        >
          <Link2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          title={mediaOption === 'video' ? 'Switch media mode to Image or Both to insert image' : 'Insert Image with Caption'}
          onClick={() => handleOpenMediaModal('image')}
          disabled={mediaOption === 'video'}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--text-heading)] bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--gold)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ImageIcon className="w-3.5 h-3.5 text-[var(--gold-text)]" />
          Image
        </button>
        <button
          type="button"
          title={mediaOption === 'image' ? 'Switch media mode to Video or Both to insert video' : 'Insert Video with Caption'}
          onClick={() => handleOpenMediaModal('video')}
          disabled={mediaOption === 'image'}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--text-heading)] bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--gold)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Film className="w-3.5 h-3.5 text-[var(--accent)]" />
          Video
        </button>

        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => setSourceMode((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              sourceMode
                ? 'bg-[var(--gold)]/15 text-[var(--gold-text)] border-[var(--gold)]'
                : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border)] hover:text-[var(--text-heading)]'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            {sourceMode ? 'Visual Editor' : 'HTML Source'}
          </button>
        </div>
      </div>

      {/* Inline Link Insertion Bar */}
      {linkModalOpen && (
        <form
          onSubmit={handleInsertLink}
          className="p-3 bg-[var(--surface-raised)] border-b border-[var(--border)] flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            value={linkText}
            onChange={(e) => setLinkText(e.target.value)}
            placeholder="Link display text"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] px-3 py-1.5 text-xs rounded-lg flex-1 min-w-[160px]"
          />
          <input
            type="url"
            required
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://example.com"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] px-3 py-1.5 text-xs rounded-lg flex-1 min-w-[200px]"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent)] text-white"
          >
            <Check className="w-3.5 h-3.5" />
            Insert Link
          </button>
          <button
            type="button"
            onClick={() => setLinkModalOpen(false)}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-heading)]"
          >
            <X className="w-4 h-4" />
          </button>
        </form>
      )}

      {/* Inline Media Insertion Modal Panel */}
      {mediaModalType && (
        <form
          onSubmit={handleInsertMediaFromModal}
          className="p-4 bg-[var(--surface-raised)] border-b border-[var(--border)] space-y-3"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-heading)]">
              {mediaModalType === 'video' ? 'Embed Video Inside Article' : 'Embed Image Inside Article'}
            </h4>
            <button
              type="button"
              onClick={() => setMediaModalType(null)}
              className="text-[var(--text-muted)] hover:text-[var(--text-heading)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                Upload to Cloudinary ({mediaModalType === 'video' ? 'MP4 / WebM ≤ 50MB' : 'JPG / PNG / WebP ≤ 10MB'})
              </label>
              <label className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface)] hover:border-[var(--gold)] cursor-pointer text-xs text-[var(--text-heading)]">
                {uploadingMedia ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[var(--gold-text)]" />
                    Uploading... {uploadProgress}%
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4 text-[var(--gold-text)]" />
                    Choose {mediaModalType === 'video' ? 'Video' : 'Image'} File
                  </>
                )}
                <input
                  type="file"
                  accept={mediaModalType === 'video' ? 'video/mp4,video/webm' : 'image/jpeg,image/png,image/webp'}
                  className="hidden"
                  disabled={uploadingMedia}
                  onChange={(e) => handleDirectMediaUpload(e.target.files?.[0], false)}
                />
              </label>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                Or Paste Cloudinary / Media URL
              </label>
              <input
                type="url"
                value={mediaUrlInput}
                onChange={(e) => setMediaUrlInput(e.target.value)}
                placeholder="https://res.cloudinary.com/..."
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3 py-2 text-xs rounded-lg"
              />
            </div>

            {mediaModalType === 'video' ? (
              <div>
                <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                  Video Poster / Thumbnail URL (Optional)
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={mediaThumbInput}
                    onChange={(e) => setMediaThumbInput(e.target.value)}
                    placeholder="https://res.cloudinary.com/.../thumb.jpg"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] flex-1 px-3 py-2 text-xs rounded-lg"
                  />
                  <label className="px-2.5 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs cursor-pointer hover:border-[var(--gold)]">
                    Upload
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => handleDirectMediaUpload(e.target.files?.[0], true)}
                    />
                  </label>
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                  SEO Image Alt Text
                </label>
                <input
                  type="text"
                  value={mediaAltInput}
                  onChange={(e) => setMediaAltInput(e.target.value)}
                  placeholder="e.g. Crimson bridal lehenga with zari embroidery"
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3 py-2 text-xs rounded-lg"
                />
              </div>
            )}

            <div>
              <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                Caption Below Media (Optional)
              </label>
              <input
                type="text"
                value={mediaCaptionInput}
                onChange={(e) => setMediaCaptionInput(e.target.value)}
                placeholder="Write a styling note or caption..."
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] w-full px-3 py-2 text-xs rounded-lg"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMediaModalType(null)}
              className="px-3 py-1.5 rounded-lg text-xs border border-[var(--border)] text-[var(--text-secondary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!mediaUrlInput.trim() || uploadingMedia}
              className="px-4 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent)] text-white disabled:opacity-50"
            >
              Insert Into Content
            </button>
          </div>
        </form>
      )}

      {/* Editor Surface */}
      {sourceMode ? (
        <textarea
          value={value || ''}
          onChange={(e) => {
            lastHtmlRef.current = e.target.value;
            onChange?.(e.target.value);
          }}
          rows={18}
 className="bg-[#FFFFFF] text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-black/20 transition-colors border border-[#000000] focus:border-[#000000] rounded-xl w-full p-5 font-mono text-xs leading-relaxed resize-y min-h-[380px]"
          placeholder="<p>Write or paste HTML blog article content...</p>"
        />
      ) : (
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={emitChange}
          onBlur={() => {
            saveSelection();
            emitChange();
          }}
          onMouseUp={saveSelection}
          onKeyUp={saveSelection}
          className="mc-blog-editor-canvas min-h-[380px] max-h-[680px] overflow-y-auto p-5 sm:p-6 bg-[var(--surface)] text-[var(--text-body)] focus:outline-none"
          data-placeholder="Craft your fashion story here... Place your cursor between paragraphs to insert images or videos."
        />
      )}

      <style jsx global>{`
        .mc-blog-editor-canvas:empty::before {
          content: attr(data-placeholder);
          color: var(--text-muted);
          pointer-events: none;
        }
        .mc-blog-editor-canvas h1 {
          font-family: var(--serif);
          font-size: 2rem;
          font-weight: 600;
          color: var(--text-heading);
          margin: 1.25rem 0 0.75rem;
        }
        .mc-blog-editor-canvas h2 {
          font-family: var(--serif);
          font-size: 1.55rem;
          font-weight: 600;
          color: var(--text-heading);
          margin: 1.1rem 0 0.65rem;
        }
        .mc-blog-editor-canvas h3 {
          font-family: var(--serif);
          font-size: 1.25rem;
          font-weight: 600;
          color: var(--text-heading);
          margin: 0.9rem 0 0.5rem;
        }
        .mc-blog-editor-canvas p {
          margin: 0 0 0.9rem;
          line-height: 1.75;
        }
        .mc-blog-editor-canvas ul {
          list-style-type: disc;
          margin: 0.75rem 0 1rem 1.5rem;
        }
        .mc-blog-editor-canvas ol {
          list-style-type: decimal;
          margin: 0.75rem 0 1rem 1.5rem;
        }
        .mc-blog-editor-canvas blockquote {
          border-left: 3px solid var(--gold);
          padding: 0.75rem 1rem;
          margin: 1rem 0;
          background: var(--surface-raised);
          font-style: italic;
        }
        .mc-blog-editor-canvas a {
          color: var(--accent);
          text-decoration: underline;
        }
        .mc-blog-editor-canvas figure.blog-media-figure {
          margin: 1.25rem auto;
          border: 1px solid var(--border);
          border-radius: 0.75rem;
          overflow: hidden;
          background: var(--surface-raised);
          max-width: 680px;
        }
        .mc-blog-editor-canvas figure.blog-media-figure img,
        .mc-blog-editor-canvas figure.blog-media-figure video {
          width: 100%;
          max-height: 360px;
          object-fit: cover;
          display: block;
          background: #0a0908;
        }
        .mc-blog-editor-canvas figcaption {
          padding: 0.5rem 0.75rem;
          font-size: 0.8rem;
          color: var(--text-muted);
          text-align: center;
          border-top: 1px solid var(--border);
        }
      `}</style>
    </div>
  );
});

export default BlogRichTextEditor;

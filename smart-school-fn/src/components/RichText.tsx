import DOMPurify from 'dompurify';
import { useEffect, useState } from 'react';

/**
 * RichText - A reusable, secure rich-text rendering component.
 *
 * Safely renders HTML content while preventing XSS attacks through HTML sanitization.
 * Preserves formatting such as bold, italic, colors, lists, paragraphs, headings, etc.
 * Falls back to plain text if no valid HTML content is provided.
 *
 * @param props.content - Plain text content (used if html is not provided or empty)
 * @param props.html - HTML-formatted content to be sanitized and rendered
 * @param props.className - Optional CSS class name for the container
 * @param props.tag - Optional HTML tag for the root element (default: 'div')
 *
 * @example
 * // Using with HTML content
 * <RichText html={question.question} />
 *
 * // Using with plain text content
 * <RichText content="Plain text without HTML" />
 *
 * // Using with both (html takes precedence)
 * <RichText content="Fallback text" html={htmlContent} />
 */
interface RichTextProps {
    /** Plain text fallback content */
    content?: string;
    /** HTML-formatted content to render (takes precedence over content) */
    html?: string;
    /** Optional CSS class name */
    className?: string;
    /** Optional HTML root element tag */
    tag?: 'div' | 'p' | 'span';
}

/**
 * Sanitizes HTML to prevent XSS attacks while preserving formatting.
 * Uses DOMPurify with a strict but formatting-preserving allowed tags list.
 */
const sanitizeHTML = (html: string): string => {
    if (!html || typeof html !== 'string') {
        return '';
    }

    // Strip any javascript: or data: URLs and event handlers
    const cleanHtml = html
        .replace(/on[a-z]+="[^"]*"/g, '') // Remove event handlers
        .replace(/javascript:/gi, '') // Remove javascript: protocol
        .replace(/data:/gi, ''); // Remove data: protocol

    // DOMPurify sanitization with options that preserve formatting
    return DOMPurify.sanitize(cleanHtml, {
        // Allow common formatting tags while stripping dangerous ones
        ALLOWED_TAGS: [
            'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'strike',
            'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
            'ol', 'ul', 'li', 'dl', 'dt', 'dd',
            'a', 'img', 'div', 'span', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
            'blockquote', 'code', 'pre', 'hr',
            'sub', 'sup',
            'mark',
            'font', 'color', 'basefont',
            'center',
        ],
        ALLOWED_ATTR: [
            'href',
            'title',
            'target',
            'rel',
            'style',
            'color',
            'face',
            'size',
        ],
        // Unsafe tags/attributes will be stripped but safe ones preserved
        RETURN_DOM: false,
        RETURN_TRUSTED: false,
    });
};

/**
 * RichText - A reusable, secure rich-text rendering component.
 */
const RichText = ({ content, html, className, tag = 'div' }: RichTextProps) => {
    const [renderedHtml, setRenderedHtml] = useState<string>('');

    useEffect(() => {
        // If HTML is provided, sanitize and use it
        if (html && html.trim()) {
            const sanitized = sanitizeHTML(html);
            if (sanitized.trim()) {
                setRenderedHtml(sanitized);
                return;
            }
        }

        // Fall back to plain text content
        if (content && content.trim()) {
            // Escape HTML in plain text to display literally
            const escaped = content
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');
            setRenderedHtml(`<span>${escaped}</span>`);
        } else {
            setRenderedHtml('');
        }
    }, [content, html]);

    // Map HTML tags to appropriate React elements for better rendering
    const tagMap: Record<string, React.ComponentType> = {
        'h1': 'h1',
        'h2': 'h2',
        'h3': 'h3',
        'h4': 'h4',
        'h5': 'h5',
        'h6': 'h6',
        'p': 'p',
        'div': 'div',
        'span': 'span',
        'strong': 'strong',
        'b': 'strong',
        'em': 'i',
        'i': 'i',
        'u': 'u',
        's': 'strike',
        'strike': 'strike',
        'ol': 'ol',
        'ul': 'ul',
        'li': 'li',
        'a': 'a',
        'table': 'table',
        'thead': 'thead',
        'tbody': 'tbody',
        'tr': 'tr',
        'th': 'th',
        'td': 'td',
    };

    return (
        <tag className={className} dangerouslySetInnerHTML={{ __html: renderedHtml }} />
    );
};

export default RichText;
export { sanitizeHTML };
import { Placeholder } from "@tiptap/extensions"
import StarterKit from "@tiptap/starter-kit"

/**
 * The formatting a draft supports, matching the editor toolbar: bold, italic,
 * underline, headings, links and lists. Kept to what marketing copy needs, so
 * versions compare cleanly and the checks see plain words.
 */
export const richTextExtensions = [
  StarterKit.configure({
    heading: { levels: [2, 3] },
    code: false,
    codeBlock: false,
    blockquote: false,
    horizontalRule: false,
    strike: false,
    link: {
      openOnClick: false,
      autolink: true,
      defaultProtocol: "https",
      protocols: ["http", "https", "mailto", "tel"],
      HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" },
    },
  }),
  Placeholder.configure({ placeholder: "Write or paste your copy here." }),
]

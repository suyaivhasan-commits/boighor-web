import React, { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { SUBJECT_PALETTES } from '../constants/defaults';
import type { BookItem } from '../types';

interface BookCoverProps {
  book: BookItem;
  className?: string;
}

export const BookCover: React.FC<BookCoverProps> = ({ book, className = '' }) => {
  const [imgError, setImgError] = useState(false);
  const paletteIdx =
    book.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % SUBJECT_PALETTES.length;
  const palette = SUBJECT_PALETTES[paletteIdx];

  if (book.coverUrl && !imgError) {
    return (
      <div className={`relative overflow-hidden bg-slate-100 dark:bg-slate-800 ${className}`}>
        <img
          src={book.coverUrl}
          alt={book.title}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${palette.bg} p-3 flex flex-col justify-between text-white select-none ${className}`}
    >
      <div
        className="absolute left-0 top-0 bottom-0 w-2 opacity-80"
        style={{ backgroundColor: palette.accent }}
      />
      <div className="pl-2 flex items-center justify-between opacity-80">
        <BookOpen className="w-4 h-4" />
        <span className="text-[10px] font-medium tracking-wide opacity-90">
          {book.category === 'notes_guide' ? 'GUIDE' : 'NCTB'}
        </span>
      </div>
      <div className="pl-2 my-auto">
        <p className="text-xs sm:text-sm font-bold leading-snug line-clamp-3 text-white">
          {book.title}
        </p>
      </div>
      <div className="pl-2 text-[10px] text-white/75 truncate">
        {book.subjectName || book.className || 'বইঘর'}
      </div>
    </div>
  );
};

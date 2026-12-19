// 8c series page.tsx
import {redirect} from 'next/navigation';

// Series have been replaced by one library of characters.
export default function SeriesPage() {
  redirect('/characters');
}

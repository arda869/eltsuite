// The parts every phone screen shares. One of each: a screen for phones uses these, never a copy.
//   usePhone()      is this a phone (src/lib/useMedia.ts)? In CSS: html[data-phone]; html[data-keyboard] while its keyboard is open.
//   <PhoneBar>      the places along the bottom, with their counts. <TeacherPlaces/> is the teacher's; a learner's is in LearnerBar.tsx.
//   <PhoneBack>     the thin back arrow at the top left, in place of an app's icon.
//   <PhoneSheet>    what comes up from the bottom: a handle, its name, Close, pull down, Back. <SheetRow> is a row in one.
//   usePhotos()     adding a photo: Take a photo and Photos from this phone in a sheet, a file chooser on a computer. <PhotoRows> is its rows in a window.
//   <AccountPanel>  what your picture at the top opens.
//   <PhoneMain>     the one main button of a list, floating above the bar. It is only its icon while the page scrolls down.
//   <PhoneFoot>     the buttons at the foot of a file that is made on a phone: its settings and its main one.
//   <RowSwipe>     the buttons under a row, for a finger that moves it to the left: every list uses it.
//   <WritingBar>    the row above the keyboard while a document or a notebook page is written; <TextChoices> is the inside of its Aa sheet.
// In CSS, var(--phone-bar) is the height of the bar, 0px where there is none or while the keyboard is open.
export { usePhone } from '../../lib/useMedia';
export { PhoneBar, type PhonePlace } from './PhoneBar';
export { PhoneBack } from './PhoneBack';
export { PhoneHead } from './PhoneHead';
export { PhoneSheet, SheetRow } from './PhoneSheet';
export { usePhotos, PhotoRows, type Photos } from './Photos';
export { AccountPanel } from './AccountPanel';
export { RowSwipe } from './RowSwipe';
export { PhoneMain } from './PhoneMain';
export { PhoneFoot } from './PhoneFoot';
export { TeacherPlaces } from './TeacherPlaces';
export { WritingBar, TextChoices } from './WritingBar';

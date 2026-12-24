import { EmailLink, mail } from '../../public/EmailLink';

// For what only ELT Suite can do for an organisation (take a teacher out, change its admins, raise a limit):
// the same button in each place. It opens an email with the organisation and what they want filled in.
export function AskEltSuite({ org, subject, about, say }: { org: string; subject: string; /** What the email is for, on the window. */ about: string; /** Lines already in the email. */ say: string[] }) {
  return (
    <EmailLink className="btn small-btn" title="Ask ELT Suite" hint={about} href={mail(`${org}: ${subject}`, ['Hello,', '', ...say, '', `Organisation: ${org}`])}>
      Ask ELT Suite
    </EmailLink>
  );
}

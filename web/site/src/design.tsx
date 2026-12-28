/** A page showing the design system's parts, at /design/. */
import { Copy, Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './theme.css';
import { Confirm } from '@/components/confirm';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { NoteView } from './note';
import { Busy, Face, LiveRecording, Problem, Tell } from './views';

const COLOURS = [
  ['Primary', 'primary', 'Main buttons, headings'], ['Brand', 'brand', 'Invitations to act'], ['Background', 'background', 'The page'],
  ['Card', 'card', 'Notes and forms'], ['Muted', 'muted', 'Quiet panels'], ['Sidebar', 'sidebar', 'The list of sessions'],
  ['Success', 'success', 'Checked and copied'], ['Warning', 'warning', 'Drafts to check'], ['Destructive', 'destructive', 'Errors and deleting'],
];
const NOTE = '## Objective\n\n- **Initial /r/, word level:** 16/20, with the mouth shape modelled.\n- **/r/, sentence level:** 5/10, with a spoken model.\n\n## Assessment\n\nNot documented';

function Part({ name, about, children }: { name: string; about: string; children: ReactNode }) {
  return <section className="grid gap-6 border-t py-12 md:grid-cols-[240px_minmax(0,1fr)] md:gap-12">
    <div><h2 className="text-2xl">{name}</h2><p className="mt-2 text-sm text-muted-foreground">{about}</p></div><div className="grid gap-6">{children}</div></section>;
}
const Row = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center gap-3">{children}</div>;

function Design() {
  const [asking, setAsking] = useState(false);
  return (
    <main className="mx-auto w-[min(1120px,100%-40px)] pt-10 pb-24">
      <a className="brand" href="/"><img src="/icon.svg" alt="" />Sevawell</a>
      <h1 className="mt-14 text-5xl">Design system</h1>
      <p className="mt-4 mb-14 max-w-2xl text-lg text-muted-foreground">The parts every Sevawell screen is built from: shadcn/ui components in our own colours and type.</p>

      <Part name="Colour" about="Named by job, so a colour can change in one place.">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">{COLOURS.map(([name, key, use]) => <div key={key}>
          <div className="h-20 rounded-xl border" style={{ background: `var(--${key})` }} /><p className="mt-2 font-display font-medium">{name}</p><p className="text-sm text-muted-foreground">{use}</p></div>)}</div>
      </Part>
      <Part name="Type" about="Host Grotesk for headings and buttons. Inter for everything that is read.">
        <p className="font-display text-5xl font-medium tracking-[-.03em]">Give every patient your full attention.</p>
        <p className="font-display text-2xl font-medium tracking-[-.02em]">Clinical documentation, from session to record</p>
        <p>Mum reported home practice with picture cards on four of seven nights.</p>
        <p className="text-sm text-muted-foreground">Kept until you close this page</p>
      </Part>
      <Part name="Buttons" about="One main button in each view. Red only for deleting.">
        <Row><Button><Plus aria-hidden="true" />Main</Button><Button variant="brand">Brand</Button><Button variant="outline"><Copy aria-hidden="true" />Outline</Button><Button variant="secondary">Secondary</Button><Button variant="ghost">Ghost</Button><Button variant="destructive">Delete</Button><Button disabled>Disabled</Button></Row>
        <Row><Button size="lg">Large</Button><Button>Standard</Button><Button size="sm">Small</Button></Row>
      </Part>
      <Part name="Status" about="What state a note is in, always in words as well as colour.">
        <Row><Badge variant="warning">AI draft. A clinician must check it.</Badge><Badge variant="success">Checked by you</Badge><Badge variant="secondary">Fictional session</Badge></Row>
        <Busy>Writing the note</Busy><Tell>The transcript has changed since this was written.</Tell><Problem>The connection dropped before this finished. Try again.</Problem>
      </Part>
      <Part name="Forms" about="Every field has a label that stays visible.">
        <div className="grid max-w-md gap-5">
          <div className="grid gap-2"><Label htmlFor="d-name">Speaker A</Label><Input id="d-name" placeholder="Name or role" /></div>
          <div className="grid gap-2"><Label htmlFor="d-notes">Your own notes</Label><Textarea id="d-notes" placeholder="Scores, observations, anything not said aloud" /></div>
          <Label className="gap-3 text-base font-normal"><Checkbox defaultChecked />I have checked this against the session</Label>
        </div>
      </Part>
      <Part name="Cards and tabs" about="Cards hold one task. Tabs switch between views of the same thing.">
        <Card className="max-w-md"><CardHeader><CardTitle>Your own session</CardTitle><CardDescription>Record it, upload it or paste a transcript.</CardDescription></CardHeader>
          <CardContent>Kept until you close this page.</CardContent><CardFooter><Button>Start</Button></CardFooter></Card>
        <Tabs defaultValue="note"><TabsList><TabsTrigger value="note">Note</TabsTrigger><TabsTrigger value="empty">Handout</TabsTrigger></TabsList>
          <TabsContent value="note" className="max-w-lg pt-3"><NoteView markdown={NOTE} /></TabsContent><TabsContent value="empty" className="pt-3 text-muted-foreground">No handout yet.</TabsContent></Tabs>
      </Part>
      <Part name="Confirming" about="Asked before anything that cannot be undone.">
        <Row><Button variant="outline" onClick={() => setAsking(true)}>Delete session</Button></Row>
        <Confirm open={asking} onOpen={setAsking} danger title="Delete this session?" text="Its transcript and notes will be gone. This cannot be undone." action="Delete session" onConfirm={() => setAsking(false)} />
      </Part>
      <Part name="Session" about="Parts made for Sevawell from the ones above.">
        <Row>{['Clinician', 'Mum', 'Maya', 'Teacher'].map((n, i) => <span key={n} className="flex items-center gap-2.5 pr-3 font-medium"><Face name={n} tone={i} />{n}</span>)}</Row>
        <div className="max-w-xl"><LiveRecording seconds={1384} level={Array.from({ length: 44 }, (_, i) => Math.abs(Math.sin(i * .7) * Math.sin(i * .21)) * .5)} /></div>
      </Part>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Design />);

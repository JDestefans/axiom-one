import Link from 'next/link';

export const metadata={title:'AXIOM//ONE | Human optimization coaching',
  description:'Invitation-only coaching for wellness, human performance and accountability.'};

export default function About() {
  const support = process.env.AXIOM_PUBLIC_INQUIRY_EMAIL;
  const contact = support && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(support) ? support : null;
  return <main>
    <header>AXIOM<span>//</span>ONE</header>
    <div className="public-intro">
      <h1>Human optimization coaching</h1>
      <p>Work with a consultant to set measurable goals, understand your progress and build routines around performance, nutrition and recovery.</p>
      <Link href="/">Client and consultant sign-in</Link>
    </div>
    <div className="public-layout">
      <section><h2>Coaching approach</h2>
        <p>Start with what matters to you. Record observations, agree on practical priorities and review changes with a consultant.</p></section>
      <section><h2>Membership</h2>
        <p>Membership is invitation-only. Coaching and review take place through the client workspace and private consultant communication.</p>
        {contact?<a href={`mailto:${contact}`}>Ask about a consultation</a>:<p>Contact the consultant who invited you for membership information.</p>}</section>
    </div>
    <section aria-label="Frequently asked questions">
      <h2>Common questions</h2>
      <details><summary>Can you interpret laboratory results medically?</summary>
        <p>We help organize results and explain terminology for educational use. Discuss clinical interpretation and treatment with a licensed healthcare professional.</p></details>
      <details><summary>How do I join?</summary><p>Your consultant sends an invitation. Use it to verify your account and complete onboarding.</p></details>
      <details><summary>What if I need urgent help?</summary><p>Contact local emergency services for an emergency. Messages and records are reviewed during routine coaching.</p></details>
    </section>
    <footer className="public-footer">
      {contact&&<a href={`mailto:${contact}`}>Contact and support</a>}
    </footer>
  </main>;
}

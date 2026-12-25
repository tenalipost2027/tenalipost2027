import React from 'react';
import { Image } from 'react-native';

export function AdminSignInLayout({ children, title = 'Sign in to administration', description = 'Use your administrator account to continue.' }: { children: React.ReactNode; title?: string; description?: string }) {
  return <main className="admin-entry-page">
    <style>{`
      .admin-entry-page{flex:1;min-height:100dvh;overflow:visible;box-sizing:border-box;background:#f7f5f0;color:#17243a;font-family:system-ui,-apple-system,"Segoe UI",sans-serif}
      .admin-entry-page *{box-sizing:border-box}
      .admin-entry-header{max-width:1120px;margin:auto;padding:24px 36px;display:flex;align-items:center;gap:12px;border-bottom:1px solid #e5dfd4}
      .admin-entry-header strong{display:block;letter-spacing:1px;color:#9e1b20;font-size:18px}
      .admin-entry-header small{color:#667085;font-size:13px}
      .admin-entry-content{max-width:1120px;min-height:calc(100dvh - 91px);margin:auto;padding:40px 36px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,430px);align-items:center;gap:72px}
      .admin-entry-intro h1{font-size:42px;line-height:1.15;letter-spacing:-1px;margin:14px 0 20px;max-width:480px}
      .admin-entry-intro p{font-size:17px;line-height:1.7;color:#647084;max-width:440px}
      .admin-entry-eyebrow{color:#9e1b20;font-size:12px;font-weight:750;letter-spacing:2px;text-transform:uppercase}
      .admin-entry-tools{display:flex;gap:12px;margin-top:32px;flex-wrap:wrap}
      .admin-entry-tools span{background:#fff;border:1px solid #e9dfcf;border-radius:14px;padding:16px;flex:1;min-width:100px;font-size:14px;color:#6e181c}
      .admin-entry-tools b{display:block;font-size:23px;margin-bottom:10px}
      .admin-entry-card{min-width:0;background:white;border:1px solid #e9dfcf;border-radius:20px;padding:28px;box-shadow:0 12px 40px #38250708}
      .admin-entry-card h2{margin:0 0 8px;font-size:24px;letter-spacing:-.5px}
      .admin-entry-card>p{margin:0 0 22px;color:#667085;font-size:14px;line-height:1.6}
      .admin-entry-footer{margin-top:20px;font-size:12px;color:#667085;line-height:1.6;border-top:1px solid #eee7db;padding-top:18px}
      @media(max-width:900px){.admin-entry-content{grid-template-columns:minmax(0,460px);min-height:calc(100dvh - 79px);justify-content:center;padding:24px 24px;gap:24px}.admin-entry-intro{display:none}.admin-entry-header{padding:18px 24px}.admin-entry-card{padding:24px}}
      @media(max-width:400px){.admin-entry-content{padding:20px 12px}.admin-entry-card{padding:20px}}
    `}</style>
    <header className="admin-entry-header">
      <Image source={require('../../../assets/images/tenali_post_logo.png')} style={{ width: 42, height: 42 }} />
      <div><strong>TENALI POST</strong><small>Administration workspace</small></div>
    </header>
    <section className="admin-entry-content">
      <aside className="admin-entry-intro">
        <span className="admin-entry-eyebrow">For authorised administrators</span>
        <h1>Your teaching workspace, in one place.</h1>
        <p>Organise study folders, upload PDFs and videos, and publish practice questions for your students.</p>
        <div className="admin-entry-tools"><span><b>▤</b>Study materials</span><span><b>▷</b>Video lessons</span><span><b>✓</b>Practice & tests</span></div>
      </aside>
      <section className="admin-entry-card" aria-label="Administrator sign-in">
        <h2>{title}</h2>
        <p>{description}</p>
        {children}
        <footer className="admin-entry-footer">Access is checked by the server. Student accounts cannot open the administration workspace.</footer>
      </section>
    </section>
  </main>;
}

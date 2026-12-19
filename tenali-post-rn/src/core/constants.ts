export interface ExamCategoryMeta {
  id: string;
  title: string;
  subtitle: string;
  code: string;
  icon: string;
}

export interface LanguageMeta {
  code: 'en' | 'te' | 'hi';
  name: string;
  nativeName: string;
}

export const AppConstants = {
  appName: 'TENALI POST',
  appTagline: 'Learn • Prepare • Succeed',
  appSubtext: 'Excellence in Postal & Competitive Exams',

  // The only authorized administrator email
  authorizedAdminEmail: 'tenalipost2027@gmail.com',
  initialAdminEmail: 'tenalipost2027@gmail.com',

  exams: [
    {
      id: 'mts',
      title: 'MTS Examination',
      subtitle: 'Multi-Tasking Staff (Departmental)',
      code: 'MTS',
      icon: 'school',
    },
    {
      id: 'postman',
      title: 'Postman & Mail Guard',
      subtitle: 'Postman / Mail Guard Cadre Examination',
      code: 'PMG',
      icon: 'local_post_office',
    },
    {
      id: 'pasa',
      title: 'PA / SA Examination',
      subtitle: 'Postal Assistant & Sorting Assistant',
      code: 'PASA',
      icon: 'badge',
    },
    {
      id: 'lgo',
      title: 'LGO Examination',
      subtitle: 'Lower Grade Official Promotion',
      code: 'LGO',
      icon: 'workspace_premium',
    },
    {
      id: 'inspector',
      title: 'Inspector Posts (IP)',
      subtitle: 'Departmental Examination for IP Cadre',
      code: 'IP',
      icon: 'military_tech',
    },
  ] as ExamCategoryMeta[],

  languages: [
    { code: 'en', name: 'English', nativeName: 'English' },
    { code: 'te', name: 'Telugu', nativeName: 'తెలుగు' },
    { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी' },
  ] as LanguageMeta[],

  // Supabase Project Configuration (set in .env.local)
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL || '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '',

  // Standalone Google OAuth Client IDs (set in .env.local)
  googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '',
  googleAndroidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '',
  googleIosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '',
};

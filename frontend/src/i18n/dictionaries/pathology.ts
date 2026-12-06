// Nepali for the laboratory bench (samples, results, QC, reports, test catalogue). Owned by the pathology workflow agent.
import type { Dictionary } from '../translate';

export const pathology: Dictionary = {
  // ---- specimen-to-report flow ribbon (PathologyUi.PathologyFlowPipeline) ----------------
  'Lab Orders': 'ल्याब अर्डरहरू',
  'Requisition & pricing': 'रिक्विजिसन र मूल्य',
  'Sample Collection': 'नमूना सङ्कलन',
  'Phlebotomy & receive': 'फ्लेबोटोमी र प्राप्ति',
  'Results & Verify': 'नतिजा र प्रमाणीकरण',
  'Entry, verify & sign': 'प्रविष्टि, प्रमाणीकरण र हस्ताक्षर',
  'Reports & Deliver': 'रिपोर्ट र वितरण',
  'PDF, portal & SMS': 'PDF, पोर्टल र SMS',
  'Quality Control': 'गुणस्तर नियन्त्रण',
  'Westgard & L-J rules': 'Westgard र L-J नियमहरू',
  'Pathology clinical workflow direction': 'प्याथोलोजी क्लिनिकल कार्यप्रवाहको दिशा',
  'Lab Flow': 'ल्याब प्रवाह',

  // ---- per-specimen / result / report stage tracker (PathologyUi.PathologyJourneyBar) -----
  'Rejected · Needs Recollection': 'अस्वीकृत · पुनः सङ्कलन आवश्यक',
  Awaiting: 'पर्खाइमा',
  'In Lab': 'प्रयोगशालामा',
  'Stage: {stage}': 'चरण: {stage}',

  // ---- pathology section header & nav strip (PathologyHeader) -----------------------------
  'Laboratory requisitions, panels & pricing': 'ल्याब रिक्विजिसन, प्यानल र मूल्य',
  'Phlebotomy collection, barcodes & lab receiving': 'फ्लेबोटोमी सङ्कलन, बारकोड र ल्याब प्राप्ति',
  'Analytical result entry, verification & pathologist sign-off':
    'विश्लेषणात्मक नतिजा प्रविष्टि, प्रमाणीकरण र प्याथोलोजिस्ट हस्ताक्षर',
  'Released diagnostic reports, portal & delivery': 'जारी गरिएका निदान रिपोर्ट, पोर्टल र वितरण',
  'Internal QC runs, Westgard rules & Levey-Jennings charts':
    'आन्तरिक QC रन, Westgard नियम र Levey-Jennings चार्ट',
  'Pathology & Clinical Laboratory': 'प्याथोलोजी र क्लिनिकल प्रयोगशाला',
  'Specimen tracking, analyzer QC, pathologist sign-off & clinical report delivery':
    'नमूना ट्रयाकिङ, एनालाइजर QC, प्याथोलोजिस्ट हस्ताक्षर र क्लिनिकल रिपोर्ट वितरण',
  'Pre · Analytical · Post': 'पूर्व · विश्लेषणात्मक · पश्चात्',
  'Laboratory sections': 'प्रयोगशाला खण्डहरू',
};

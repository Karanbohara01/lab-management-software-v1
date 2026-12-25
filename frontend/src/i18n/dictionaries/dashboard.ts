// Nepali for the dashboard and analytics pages. Owned by the dashboard workflow agent.
import type { Dictionary } from '../translate';

export const dashboard: Dictionary = {
  // ---- admin overview (roles/AdminDashboard) ----------------------------------------------
  "Here's what needs attention across your laboratory today.":
    'आज तपाईंको प्रयोगशालामा ध्यान दिनुपर्ने कुराहरू यी हुन्।',
  "Here's what needs attention across your hospital today.":
    'आज तपाईंको अस्पतालमा ध्यान दिनुपर्ने कुराहरू यी हुन्।',
  'Hospital Management': 'अस्पताल व्यवस्थापन',
  'Hospital Command': 'अस्पताल कमान्ड',
  'Pathology Lab': 'प्याथोलोजी ल्याब',
  'OPD check-in': 'OPD चेक-इन',
  'Admit IPD': 'IPD भर्ना',
  'Pharmacy POS': 'फार्मेसी POS',
  '{count} appointments today': 'आज {count} भेटघाटहरू',
  '{orders} Orders · {reports} Reports': '{orders} अर्डर · {reports} रिपोर्ट',
  '{count} samples in lab': 'ल्याबमा {count} नमूना',
  'All departments': 'सबै विभागहरू',
  'All Departments': 'सबै विभागहरू',

  // ---- unified hospital action center (components/ActionCenter) ---------------------------
  'Prioritised across all hospital departments.': 'अस्पतालका सबै विभागहरूबाट प्राथमिकीकरण गरिएको।',
  'Nothing needs attention right now — all hospital desks are caught up.':
    'अहिले ध्यान दिनुपर्ने केही छैन — अस्पतालका सबै डेस्कहरू अद्यावधिक छन्।',
  'Urgent OPD cases waiting': 'आकस्मिक OPD बिरामीहरू पर्खाइमा',
  '{count} urgent outpatient case(s) flagged in the OPD queue.':
    'OPD लाइनमा {count} आकस्मिक बिरामी चिह्नित छन्।',
  'Open OPD queue': 'OPD लाइन खोल्नुहोस्',
  'Critical radiology findings': 'गम्भीर रेडियोलोजी नतिजा',
  '{count} imaging report(s) flagged with critical findings.':
    '{count} इमेजिङ रिपोर्टमा गम्भीर नतिजा भेटिएको छ।',
  'Open radiology': 'रेडियोलोजी खोल्नुहोस्',
  'Doctor prescriptions awaiting dispensing': 'वितरण पर्खिरहेका चिकित्सक प्रेस्क्रिप्सन',
  '{count} electronic prescription(s) queued at the pharmacy counter.':
    'फार्मेसी काउन्टरमा {count} डिजिटल प्रेस्क्रिप्सन पर्खाइमा छन्।',
  'Open Rx queue': 'Rx लाइन खोल्नुहोस्',
  'Radiology scans & reports pending': 'बाँकी रेडियोलोजी स्क्यान र रिपोर्ट',
  '{count} imaging study/report(s) awaiting acquisition or reporting.':
    '{count} इमेजिङ स्क्यान वा रिपोर्ट बाँकी छन्।',
  'Open worklist': 'कार्यसूची खोल्नुहोस्',
  'Patients waiting in OPD queue': 'OPD लाइनमा पर्खिरहेका बिरामीहरू',
  '{count} outpatient(s) waiting for triage or doctor consultation.':
    'ट्रायाज वा चिकित्सक परामर्शको लागि {count} बिरामी पर्खाइमा छन्।',
  'Outpatient (OPD)': 'बहिरङ्ग विभाग (OPD)',
  '{queue} Queue · {consult} Consult': '{queue} लाइनमा · {consult} परामर्शमा',
  '{count} visits today': 'आज {count} भेटहरू',
  '{count} urgent': '{count} आकस्मिक',
  'Dermatology & Laser': 'छाला रोग र लेजर',
  '{visits} Visits · {active} Active': '{visits} भेट · {active} सक्रिय',
  '{done} done · {photos} photos': '{done} सम्पन्न · {photos} फोटो',
  'Dental & Oral Surgery': 'दन्त र मुख शल्यक्रिया',
  '{done} done · {packages} packages': '{done} सम्पन्न · {packages} प्याकेज',
  'IPD Occupancy & Admitted': 'IPD बेड प्रयोग र भर्ना',
  '{occupied} / {total} Beds': '{occupied} / {total} बेड',
  '{count} active inpatients': '{count} भर्ना रहेका बिरामी',
  'Radiology Worklist': 'रेडियोलोजी कार्यसूची',
  '{scans} Scan · {reports} Report': '{scans} स्क्यान · {reports} रिपोर्ट',
  '{total} total orders · {critical} critical': 'जम्मा {total} अर्डर · {critical} गम्भीर',
  'Pharmacy & Prescriptions': 'फार्मेसी र प्रेस्क्रिप्सन',
  '{count} Pending Rx': '{count} Rx बाँकी',
  '{count} total dispensed bills': 'जम्मा {count} वितरण बिल',
  'Hospital-Wide Dues': 'अस्पतालभरिको बाँकी रकम',
  'Branch Dues': 'शाखाको बाँकी रकम',
  'Operational overview for {branch}.': '{branch} शाखाको आजको सञ्चालन विवरण।',
  'Clinical desks idle today': 'आज निष्क्रिय क्लिनिकल डेस्कहरू',
  'Expand cards': 'कार्डहरू देखाउनुहोस्',
  'Compact idle desks': 'निष्क्रिय डेस्क संक्षिप्त गर्नुहोस्',
  OPD: 'OPD',
  IPD: 'IPD',
  'Lab · IPD · Radiology · Pharmacy': 'ल्याब · IPD · रेडियोलोजी · फार्मेसी',

  // ---- hospital-wide patient journey ribbon (components/HospitalCareFlow) -----------------
  'Hospital care flow': 'अस्पतालको बिरामी प्रवाह',
  'Care flow': 'सेवा प्रवाह',
  'Reception & OPD': 'रिसेप्सन र OPD',
  'Token, triage, consult': 'टोकन, ट्रायाज, परामर्श',
  'Orders, samples, results': 'अर्डर, नमूना, नतिजा',
  Radiology: 'रेडियोलोजी',
  'Scans & reports': 'स्क्यान र रिपोर्ट',
  Pharmacy: 'फार्मेसी',
  'Rx queue & dispensing': 'Rx लाइन र वितरण',
  'Inpatient (IPD)': 'भर्ना बिरामी (IPD)',
  'Beds & admissions': 'बेड र भर्ना',
  'Invoices & dues': 'इनभ्वाइस र बाँकी',

  // ---- pathologist worklist (components/queues/ResultsToAuthorize) ------------------------
  'Results to approve': 'स्वीकृत गर्ने नतिजाहरू',
  'Nothing is waiting on approval.': 'स्वीकृतिको लागि केही पर्खाइमा छैन।',

  // ---- laboratory pipeline (components/WorkflowPipeline) ----------------------------------
  'Needs attention': 'ध्यान दिनुपर्ने',
  'Result approval': 'नतिजा स्वीकृति',

  // ---- pathologist dashboard header (roles/PathologistDashboard) --------------------------
  'Critical results, pending approvals and reports to sign.':
    'गम्भीर नतिजाहरू, बाँकी स्वीकृति र हस्ताक्षर गर्नुपर्ने रिपोर्टहरू।',
  'Unable to load report details': 'रिपोर्ट विवरण लोड गर्न सकिएन',
};

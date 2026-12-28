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

  // ---- hospital staff role dashboards (Nurse, Pharmacist, Radiologist, Reception, Doctor) -
  'Occupied beds': 'भरिएका बेडहरू',
  'Active inpatients': 'भर्ना रहेका बिरामीहरू',
  'Awaiting OPD triage': 'OPD ट्रायाज पर्खाइमा',
  'Pending ward indents': 'बाँकी वार्ड इन्डेन्टहरू',
  'Bed census': 'बेड विवरण',
  'OPD triage': 'OPD ट्रायाज',
  'Live ward census, inpatient care, and OPD nursing triage.':
    'प्रत्यक्ष वार्ड बेड विवरण, भर्ना बिरामी स्याहार र OPD नर्सिङ ट्रायाज।',
  'Admissions roster': 'भर्ना सूची',
  'Discharge clearance': 'डिस्चार्ज प्रक्रिया',
  'Ward indents': 'वार्ड इन्डेन्ट',
  'OPD queue': 'OPD लाइन',
  'Admitted ward patients ready for vitals, MAR, and shift handover.':
    'भाइटल्स, औषधि तालिका र शिफ्ट हस्तान्तरणको लागि भर्ना बिरामीहरू।',
  'No active inpatient admissions right now.': 'अहिले कुनै सक्रिय भर्ना बिरामी छैनन्।',
  Workstation: 'कार्यकेन्द्र',
  'OPD triage queue': 'OPD ट्रायाज लाइन',
  'Checked-in outpatients waiting for vitals before consultation.':
    'परामर्शअघि भाइटल्स जाँचको पर्खाइमा रहेका OPD बिरामीहरू।',
  'All checked-in OPD patients have triage vitals recorded.':
    'चेक-इन भएका सबै OPD बिरामीको ट्रायाज भाइटल्स दर्ता भइसकेको छ।',
  'Record vitals': 'भाइटल्स दर्ता',
  'Ward occupancy': 'वार्ड बेड प्रयोग',
  'Bed availability across active hospital wards.': 'सक्रिय अस्पताल वार्डहरूमा बेडको उपलब्धता।',
  vacant: 'खाली',
  'Ward medication indents': 'वार्ड औषधि इन्डेन्ट',
  'Pending medicine supply requests submitted by nursing stations.':
    'नर्सिङ स्टेसनबाट पठाइएका बाँकी औषधि मागहरू।',
  'No pending ward medication indents.': 'कुनै बाँकी वार्ड औषधि इन्डेन्ट छैन।',
  items: 'वस्तु',

  'Doctor e-prescriptions, counter POS, ward indents, and stock alerts.':
    'चिकित्सक इ-प्रेस्क्रिप्सन, काउन्टर POS, वार्ड इन्डेन्ट र स्टक सूचना।',
  'Open POS': 'POS खोल्नुहोस्',
  Prescriptions: 'प्रेस्क्रिप्सनहरू',
  'Expiry alerts': 'म्याद सूचना',
  'Reorder stock': 'पुनः अर्डर स्टक',
  'Narcotics register': 'नार्कोटिक्स रजिस्टर',
  'Pending prescriptions': 'बाँकी प्रेस्क्रिप्सन',
  "Today's pharmacy sales": 'आजको फार्मेसी बिक्री',
  'Low stock items': 'कम स्टक सामग्री',
  'Expiring in 30 days': '३० दिनभित्र म्याद सकिने',
  'Pending e-prescriptions': 'बाँकी इ-प्रेस्क्रिप्सनहरू',
  'Doctor prescriptions ready to dispense at Pharmacy POS.':
    'फार्मेसी POS बाट वितरणको लागि तयार चिकित्सक प्रेस्क्रिप्सनहरू।',
  'No pending doctor prescriptions right now.': 'अहिले कुनै बाँकी चिकित्सक प्रेस्क्रिप्सन छैन।',
  Dispense: 'वितरण गर्नुहोस्',
  'Inpatient ward supply requests waiting for pharmacy fulfillment.':
    'फार्मेसीबाट आपूर्तिको पर्खाइमा रहेका भर्ना वार्डका मागहरू।',
  Fulfill: 'पूरा गर्नुहोस्',
  'Batches expiring soon': 'चाँडै म्याद सकिने ब्याचहरू',
  'Medicine batches expiring within the next 60 days.': 'आगामी ६० दिनभित्र म्याद सकिने औषधि ब्याचहरू।',
  'No batches expiring within 60 days.': 'आगामी ६० दिनभित्र म्याद सकिने कुनै ब्याच छैन।',
  Expires: 'म्याद',
  'units left': 'एकाइ बाँकी',
  Expired: 'म्याद सकिएको',
  Expiring: 'म्याद सकिँदै',
  'Recent pharmacy sales': 'हालैका फार्मेसी बिक्री',
  'Latest dispensed bills and inpatient medication charges.':
    'हालै वितरण गरिएका बिल र भर्ना बिरामीको औषधि शुल्क।',
  'No pharmacy bills dispensed yet today.': 'आज अहिलेसम्म कुनै फार्मेसी बिल काटिएको छैन।',

  'Modality worklist, image acquisition, and urgent imaging orders.':
    'मोडालिटी कार्यसूची, इमेज संकलन र आकस्मिक इमेजिङ अर्डरहरू।',
  'Studies awaiting reporting, critical findings, and imaging worklist.':
    'रिपोर्ट पर्खिरहेका स्क्यान, गम्भीर नतिजा र इमेजिङ कार्यसूची।',
  'Imaging queue': 'इमेजिङ लाइन',
  'Reporting desk': 'रिपोर्टिङ डेस्क',
  'PACS studies': 'PACS अध्ययन',
  'Report templates': 'रिपोर्ट टेम्प्लेट',
  "Today's imaging orders": 'आजका इमेजिङ अर्डर',
  'Pending acquisitions': 'बाँकी स्क्यान संकलन',
  'Pending reports': 'बाँकी रिपोर्टहरू',
  'Critical findings': 'गम्भीर नतिजाहरू',
  'Studies awaiting reporting': 'रिपोर्टिङ पर्खिरहेका अध्ययनहरू',
  'Acquired PACS studies ready for radiologist interpretation.':
    'रेडियोलोजिस्टको व्याख्याको लागि तयार PACS अध्ययनहरू।',
  'Every acquired study has been reported.': 'संकलन गरिएका सबै अध्ययनको रिपोर्ट तयार भइसकेको छ।',
  Report: 'रिपोर्ट',
  'Modality acquisition worklist': 'मोडालिटी संकलन कार्यसूची',
  'Ordered imaging scans awaiting capture by modality technologists.':
    'टेक्नोलोजिस्टद्वारा स्क्यान संकलनको पर्खाइमा रहेका इमेजिङ अर्डरहरू।',
  'No pending imaging acquisitions right now.': 'अहिले कुनै बाँकी इमेजिङ संकलन छैन।',
  'Imaging study': 'इमेजिङ अध्ययन',
  Acquire: 'संकलन गर्नुहोस्',
  'Critical imaging alerts': 'गम्भीर इमेजिङ सूचनाहरू',
  'Flagged radiology findings requiring prompt clinician communication.':
    'चिकित्सकलाई तुरुन्त जानकारी दिनुपर्ने गम्भीर रेडियोलोजी नतिजाहरू।',
  'No critical imaging alerts logged.': 'कुनै गम्भीर इमेजिङ सूचना दर्ता भएको छैन।',

  'OPD queue waiting': 'OPD लाइन पर्खाइ',
  'Registrations, OPD check-ins, appointments, admissions, and front-desk billing.':
    'दर्ता, OPD चेक-इन, भेटघाट, भर्ना र फ्रन्ट-डेस्क बिलिङ।',
  'Order imaging': 'इमेजिङ अर्डर',
  'New lab order': 'नयाँ ल्याब अर्डर',
  'Master bill': 'मास्टर बिल',
  'Live OPD queue': 'प्रत्यक्ष OPD लाइन',
  'Outpatients checked in today waiting for triage or consultation.':
    'आज चेक-इन भई ट्रायाज वा परामर्शको पर्खाइमा रहेका बिरामीहरू।',
  'No patients currently waiting in the OPD queue.': 'अहिले OPD लाइनमा कुनै बिरामी पर्खाइमा छैनन्।',
  'Fee due': 'बाँकी शुल्क',

  'Outpatient consultation queue, inpatient rounds, and diagnostic reports.':
    'OPD परामर्श लाइन, भर्ना बिरामी राउन्ड र परीक्षण रिपोर्टहरू।',
  'Doctor desk': 'चिकित्सक डेस्क',
  'Inpatient rounds': 'भर्ना राउन्ड',
  'OPD consultation queue': 'OPD परामर्श लाइन',
  'Patients checked in today ready for clinician consultation and EMR orders.':
    'चिकित्सक परामर्श र EMR अर्डरको लागि आज चेक-इन भएका बिरामीहरू।',
  'No patients currently waiting for consultation.': 'अहिले परामर्शको पर्खाइमा कुनै बिरामी छैनन्।',
  'Open EMR': 'EMR खोल्नुहोस्',

  'Start OPD': 'OPD सुरु',
  Imaging: 'इमेजिङ',
  'Lab order': 'ल्याब अर्डर',

  'Supplier purchases (GRN), medicine formulary, reorder alerts, and expiry tracking.':
    'सप्लायर खरिद (GRN), औषधि सूची, रिअर्डर सूचना र म्याद निगरानी।',
  'Counter POS, doctor e-prescriptions, ward indents, and expiry alerts.':
    'काउन्टर POS, चिकित्सक ई-पर्चा, वार्ड इन्डेन्ट र म्याद सूचना।',
  'Purchases (GRN)': 'खरिद (GRN)',
  'Medicines catalog': 'औषधि सूची',
  Wholesalers: 'थोक विक्रेता',
  'Recent GRN purchases': 'हालैका GRN खरिदहरू',
  'Latest supplier stock inward invoices logged in the pharmacy store.':
    'फार्मेसी स्टोरमा दर्ता भएका हालैका सप्लायर स्टक खरिद बिलहरू।',
  'No supplier GRN purchases logged yet.': 'अहिलेसम्म कुनै सप्लायर GRN खरिद दर्ता भएको छैन।',

  'Billing Counter': 'बिलिङ काउन्टर',
  'Clinic Dues': 'क्लिनिक बाँकी रकम',
  'Dental Clinic': 'डेन्टल क्लिनिक',
  'Chair queue & odontogram': 'चेयर लाइन र ओडोन्टोग्राम',
  'POS, dues & IRD bills': 'POS, बाँकी रकम र IRD बिल',
  'Dental Desk & Odontogram': 'डेन्टल डेस्क र ओडोन्टोग्राम',
  "Today's dental chair schedule": 'आजको डेन्टल चेयर तालिका',
  'Patients checked in today ready for odontogram charting, perio exam, and procedures.':
    'ओडोन्टोग्राम चार्टिङ, पेरियो जाँच र प्रक्रियाको लागि आज चेक-इन भएका बिरामीहरू।',
  'No dental consultations scheduled today.': 'आजको लागि कुनै डेन्टल परामर्श तय छैन।',
  "Today's dental visits": 'आजका डेन्टल भिजिटहरू',
  "Today's dental chair queue": 'आजको डेन्टल चेयर लाइन',
  'Patients checked in for dental consultations, procedures, and follow-ups today.':
    'आज डेन्टल परामर्श, उपचार प्रक्रिया र फलो-अपका लागि चेक-इन भएका बिरामीहरू।',
  'No dental visits scheduled for today.': 'आजको लागि कुनै डेन्टल भिजिट छैन।',
  'Pending orders & counter dues': 'बाँकी अर्डर र काउन्टर बक्यौता',
  'Unbilled consultations, procedures, and balances ready for Billing Counter settlement.':
    'बिलिङ काउन्टरमा भुक्तानीका लागि तयार बिल नकाटिएका परामर्श, प्रक्रिया र बक्यौताहरू।',
  'No pending orders waiting for payment.': 'भुक्तानीको पर्खाइमा कुनै बाँकी अर्डर छैन।',
  'Search patients, dental, invoices, pages…': 'बिरामी, डेन्टल, बिल, पेज खोज्नुहोस्…',
};

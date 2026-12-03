import { lazy, Suspense, useEffect, startTransition } from 'react';
import { createBrowserRouter, RouterProvider, Navigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
// import axios from "axios";
import { Toaster } from "react-hot-toast";
import API from "./utils/api.js";
import { setUser } from "./redux/authSlice.js";
// import { USER_API_END_POINT } from "./utils/ApiEndPoint";

import JobDetailsProvider from "./context/JobDetailsContext";
import { NotificationProvider } from './context/NotificationContext';
import { MessageProvider } from './context/MessageContext';

import ProtectedUserRoute from "./components/user/ProtectedUserRoute";
import NoIndex from "./components/SEO/NoIndex.jsx";
// WhatsApp support widget is intentionally disabled.
// import WhatsAppFloat from "./components/shared/WhatsAppFloat";
import JobseekerChatbot from "./components/chat/JobseekerChatbot";
import RecruiterChatbot from "./components/chat/RecruiterChatbot";
import ProtectedRecruiterRoute from "./components/recruiter/ProtectedRecruiterRoute";
import WalkInHyderabadBlog from './components/Walkinhyderabadblog.jsx';
import CandidateScreeningBlog from './components/CandidateScreeningBlog.jsx';
import CreatingSuccessfulCV from './components/CreatingSuccesfulCVBlogs.jsx';
import ATSOptimizationBlog from './components/AtsoptimizationBlog.jsx';
import UsingKeywordsBlog from './components/UsingkeywordsBlogs.jsx';
import InterviewPreparationBlog from './components/Interviewpreparationblog.jsx';
import BehavioralInterviewTechniquesBlog from './components/Behavioralinterviewtechniquesblog.jsx';
import CulturalFitAssessmentBlog from './components/Culturalfitassessmentblog.jsx';

const JobSeekerCalendar = lazy(() => import("./pages/user/JobSeekerCalendar"));
const RecruiterCalendar = lazy(() => import("./pages/recruiter/RecruiterCalendar"));

// ── Auth ──
const Home = lazy(() => import("./pages/Home"));
const AuthPage = lazy(() => import('./components/auth/user/AuthPage'));
const JobseekerLogin = lazy(() => import('@/components/auth/user/JobseekerLogin'));
const RecruiterLogin = lazy(() => import('@/components/auth/recruiter/RecruiterLogin'));
const SignupPage = lazy(() => import("./components/shared/SignupPage"));
// const JobSeekerSignup         = lazy(() => import("./components/auth/user/Signup"));
const RecruiterSignup = lazy(() => import("./components/auth/recruiter/Signup.jsx"));
const LearnersTrackLogin = lazy(() => import("./components/auth/user/LearnersTrackLogin"));
const LearnersTrackSignup = lazy(() => import("./components/auth/user/LearnersTrackSignup"));
const VerifyEmail = lazy(() => import("./components/VerifyEmail"));
const VerifyNumber = lazy(() => import("./components/VerifyNumber"));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const PageNotFound = lazy(() => import("./pages/PageNotFound"));

// ── User pages ──
const Jobs = lazy(() => import("./pages/job/Jobs"));
const JobDescription = lazy(() => import("./pages/job/JobDescription"));
const SavedJobs = lazy(() => import("./pages/job/SavedJob"));
const MainApply = lazy(() => import("./components/ApplyJobs/MainApply"));
const ReportJob = lazy(() => import("./pages/job/ReportJob"));
const Success = lazy(() => import("./pages/job/Success"));
const UserProfile = lazy(() => import("./pages/user/UserProfile"));
const SettingsPolicy = lazy(() => import("./pages/user/SettingsPolicy"));
const ResumeAnalyzer = lazy(() => import("./components/ResumeAnalyzer"));
const ReferAndBoost = lazy(() => import("./pages/ReferAndBoost"));
const NotificationPage = lazy(() => import("./components/notifications/NotificationPage"));
const MessagingPage = lazy(() => import("./components/messaging/MessagingPage"));

// ── Service / info pages ──
const About = lazy(() => import("./pages/services/About"));
const Contact = lazy(() => import("./pages/services/Contact"));
const OurService = lazy(() => import("./pages/services/OurService"));
const MainBlogPage = lazy(() => import("./components/Main_blog_page"));
const BlogsPage = lazy(() => import("./pages/services/Blogs"));
const BlogDetail = lazy(() => import("./pages/services/BlogDetail"));
const BlogPostDetail = lazy(() => import("./pages/services/BlogPostDetail"));
const PrivacyPolicy = lazy(() => import("./pages/policies/PrivacyPolicy"));
const RefundAndReturnPolicy = lazy(() => import("./pages/policies/RefundAndReturnPolicy"));
const TermsAndConditions = lazy(() => import("./pages/policies/TermsAndConditions"));
const HowWeHire = lazy(() => import("./components/HowWeHire"));
const TheFutureTechnology = lazy(() => import("./components/TheFutureTechnology"));
const HiringInsights = lazy(() => import("./pages/HiringInsights"));
const InsightDetail = lazy(() => import("./pages/InsightDetail"));
const InsightsDashboard = lazy(() => import("./pages/InsightsDashboard"));
const InsightApproval = lazy(() => import("./pages/InsightApproval"));
const CareerAdvice = lazy(() => import("./components/CareerAdvice"));
const ITJobsBlog = lazy(() => import("./components/Itjobsblog.jsx"));
const FresherNExp = lazy(() => import("./components/Fresher_N_Exp"));
const ResumeFresherGuide = lazy(() => import("./components/ResumeFresherGuide"));
const SkillsFreshers = lazy(() => import("./components/SkillsFreshers"));
const HRInterviewBlog = lazy(() => import("./components/HRInterviewblog"));
const HyderabadJobsBlog = lazy(() => import("./components/Hyderabadjobsblog"));
const JobPortalsBlog = lazy(() => import("./components/Jobportalsblog"));
const RemoteJobsBlog = lazy(() => import("./components/Remotejobspost"));
const Apply50JobsBlog = lazy(() => import("./components/Apply50jobsblog"));
const CareerAfterGraduation = lazy(() => import("./components/Careeroptionaftergraduationblog"));
const ITvsNonITJobs = lazy(() => import("./components/ITvsNonITJobs"));
const HighPayingSkills3Months = lazy(() => import("./components/HighPayingSkills3Months"));
const HireRightCandidateFaster = lazy(() => import("./components/HireRightCandidateFaster"));
const HiringMistakeBlog = lazy(() => import("./components/HiringMistakesBlog"));
const ResumeMistakeBlog = lazy(() => import("./components/ResumeMistakesBlog"));
const ResumATSFriendlyBlog = lazy(() => import("./components/ResumATSFriendlyBlog"));
const InterviewQuestionsBlog = lazy(() => import("./components/InterviewQuestionsBlog"));
const SwitchToITNoCoding = lazy(() => import("./components/SwitchToITNoCoding"));

const TheFuture = lazy(() => import("./components/TheFuture"));
const ProductDetailPage = lazy(() => import("./components/ProductDetailPage"));

// ── Recruiter pages ──
const RequireCompany = lazy(() => import("./components/recruiter/RequireCompany"));
const RecruiterDashboard = lazy(() => import("./pages/recruiter/RecruiterDashboard"));
const RecruiterHome = lazy(() => import("./pages/recruiter/RecruiterHome"));
const PostJob = lazy(() => import("./pages/recruiter/postJob/PostJob"));
const RecruiterProfile = lazy(() => import("./pages/recruiter/RecruiterProfile"));
const OutreachHub = lazy(() => import("./pages/recruiter/OutreachHub"));
const AddRecruiter = lazy(() => import("./pages/recruiter/AddRecruiter"));
const CompanyDetails = lazy(() => import("./pages/recruiter/CompanyDetails"));
const CreateCompany = lazy(() => import("./pages/recruiter/CreateCompany"));
const PostedJobList = lazy(() => import("./pages/recruiter/PostedJobList"));
const RecruiterPlans = lazy(() => import("./pages/recruiter/RecruiterPlans"));
const JobDetail = lazy(() => import("./pages/recruiter/JobDetail"));
const RecruiterList = lazy(() => import("./pages/recruiter/RecruiterList"));
const AppliedCandidatesList = lazy(() => import("./pages/recruiter/AppliedCandidatesList"));
const RecruitersDetails = lazy(() => import("./pages/recruiter/rec_job_details/RecruitersDetails"));
const CurrentPlans = lazy(() => import("./pages/recruiter/CurrentPlans"));
const CandidateList = lazy(() => import("./pages/recruiter/candidate/CandidateList"));
const CandidateInformation = lazy(() => import("./pages/recruiter/candidate/CandidateInformation"));
const CandidatePlans = lazy(() => import("./pages/recruiter/candidate/CandidatePlans"));
const CandidateDatabase = lazy(() => import("./pages/recruiter/candidate/CandidateDatabase"));
const CopilotChat = lazy(() => import("./pages/recruiter/CopilotChat"));
const AllApplicantsList = lazy(() => import("./pages/recruiter/AllApplicantsList"));
const DeleteAccount = lazy(() => import("./pages/recruiter/DeleteAccount"));
const InviteAndEarn = lazy(() => import("./pages/recruiter/InviteAndEarn"));
const RecruiterResumeAnalyzer = lazy(() => import("./pages/recruiter/ResumeAnalyzer"));
const PremiumDashboard = lazy(() => import("./pages/dashboard/PremiumDashboard"));
const ProtectedChatRoute = lazy(() => import("./components/shared/ProtectedChatRoute"));
// Plan-based dashboard router
// PRO = "Pro Plan" (25 jobs), ENTERPRISE = "Enterprise Plan" (unlimited)
// FREE, STANDARD (Growth), PREMIUM (Scale) → RecruiterHome
const PREMIUM_PLANS = ["PRO", "ENTERPRISE"];
function DashboardRouter() {
  const { company } = useSelector((s) => s.company);
  const plan = company?.plan || "FREE";
  if (PREMIUM_PLANS.includes(plan)) {
    return <PremiumDashboard />;
  }
  return <RecruiterHome />;
}
const CustomPlanRequest = lazy(
  () => import("./pages/recruiter/CustomPlanRequest")

);

const MyCustomPlanRequests = lazy(
  () => import("./pages/recruiter/MyCustomPlanRequests")
);

const CustomPlanRequestDetails = lazy(
  () => import("./pages/recruiter/CustomPlanRequestDetails")
);

// ── Admin / DigitalMarketer ──
const AdminLogin = lazy(() => import("./components/auth/admin/AdminLogin"));
const AdminLayout = lazy(() => import("./components/admin/AdminLayout"));
const DigitalMarketerLogin = lazy(() => import("./components/auth/digitalmarketer/DigitalMarketerLogin"));

 

// ── Campus ──
const CampusPlacementDashboard = lazy(() => import('@/components/Campus/campusDashboard'));
const CollegeDetails = lazy(() => import('@/components/Campus/CollegeDetails'));
const CollegeLogin = lazy(() => import('@/components/Campus/CollegeLogin'));
const CollegeSignup = lazy(() => import('@/components/Campus/CollegeSignup'));
const StudentSignup = lazy(() => import('@/components/Campus/StudentSignup'));

// ── Courses ──
const TrainingCoursesPage = lazy(() => import('./pages/course/CourseMain'));
const PythonCoursePage = lazy(() => import('./pages/course/python'));
const JavaCoursePage = lazy(() => import('./pages/course/java'));
const DataSciencePage = lazy(() => import('./pages/course/DataScience'));
const DigitalMarketingPage = lazy(() => import('./pages/course/DigitalMarketing'));
const DataAnalyticsPage = lazy(() => import('./pages/course/DataAnalytics'));
const SalesforcePage = lazy(() => import('./pages/course/saleforcePage'));
const AWSDevOpsCoursePage = lazy(() => import('./pages/course/AWSDevOpsCoursePage'));
const BIMCoursePage = lazy(() => import('./pages/course/BIMCoursePage'));
const MedicalCodingCoursePage = lazy(() => import('./pages/course/MedicalCodingCoursePage'));
const SAPFICOCoursePage = lazy(() => import('./pages/course/SAPFICOCoursePage'));
const TestingToolsCoursePage = lazy(() => import('./pages/course/TestingToolsCoursePage'));
const VLSICoursePage = lazy(() => import('./pages/course/VLSICoursePage'));
const MultimediaCoursePage = lazy(() => import('./pages/course/MultimediaCoursePage'));
const AdvancedExcelCoursePage = lazy(() => import('./pages/course/AdvancedExcelCoursePage'));
const AutoCADCoursePage = lazy(() => import('./pages/course/AutoCADCoursePage'));
const RevitMEPCoursePage = lazy(() => import('./pages/course/RevitMEPCoursePage'));
const BusinessAnalystPage = lazy(() => import('./pages/course/BusinessAnalystPage'));
const GenerativeAIPage = lazy(() => import('./pages/course/GenerativeAIPage'));
const SAPMMPage = lazy(() => import('./pages/course/SAPMMPage'));
const CyberSecurityPage = lazy(() => import('./pages/course/CyberSecurityPage'));
const PMPPage = lazy(() => import('./pages/course/PMPPage'));

const PageLoader = () => (
  <div className="min-h-screen flex items-center justify-center bg-white dark:bg-gray-950">
    <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
  </div>
);

// Router defined outside component — never recreated on re-render
const appRouter = createBrowserRouter([
  { path: "/", element: <Home /> },
  { path: "/Main_blog_page", element: <MainBlogPage /> },
  { path: "/blogs", element: <BlogsPage /> },
  { path: "/blogs/:slug", element: <BlogPostDetail /> },  // DB-driven article (GET /api/v1/blogs/:slug)
  { path: "/blog/:id", element: <BlogDetail /> },
  { path: "/about", element: <About /> },
  { path: "/auth", element: <AuthPage /> },
  { path: "/login", element: <AuthPage /> },
  { path: "/signup", element: <><NoIndex /><AuthPage /></> },
  { path: "/great-hire/services", element: <OurService /> },
  { path: "/contact", element: <Contact /> },
  { path: "/HowWeHire", element: <HowWeHire /> },
  { path: "/TheFutureTechnology", element: <TheFutureTechnology /> },
  { path: "/HiringInsights", element: <HiringInsights /> },
  { path: "/InsightDetail/:id", element: <InsightDetail /> },
  { path: "/InsightsDashboard", element: <><NoIndex /><InsightsDashboard /></> },
  { path: "/InsightApproval", element: <><NoIndex /><InsightApproval /></> },
  { path: "/hiring-insights/:id", element: <InsightDetail /> },
  { path: "/CareerAdvice", element: <CareerAdvice /> },
  { path: "/CareerAdvice/4", element: <ITJobsBlog /> },
  { path: "/CareerAdvice/5", element: <FresherNExp /> },
  { path: "/CareerAdvice/6", element: <ResumeFresherGuide /> },
  { path: "/CareerAdvice/7", element: <SkillsFreshers /> },
  { path: "/CareerAdvice/8", element: <HRInterviewBlog /> },
  { path: "/TrendingTopics/9", element: <ResumATSFriendlyBlog /> },
  { path: "/TrendingTopics/10", element: <InterviewQuestionsBlog /> },
  { path: "/HiringAdvice/4", element: <HyderabadJobsBlog /> },
  { path: "/HiringAdvice/5", element: <JobPortalsBlog /> },
  { path: "/HiringAdvice/6", element: <RemoteJobsBlog /> },
  { path: "/HiringAdvice/7", element: <WalkInHyderabadBlog /> },
  { path: "/HiringAdvice/8", element: <Apply50JobsBlog /> },
  { path: "/TrendingTopics/8", element: <ResumeMistakeBlog /> },
  { path: "/TrendingTopics/4", element: <CareerAfterGraduation /> },
  { path: "/TrendingTopics/5", element: <ITvsNonITJobs /> },
  { path: "/TrendingTopics/6", element: <HighPayingSkills3Months /> },
  { path: "/CarouselItems/1", element: <HireRightCandidateFaster /> },
  { path: "/CarouselItems/2", element: <HiringMistakeBlog /> },
  { path: "/CarouselItems/3", element: <CandidateScreeningBlog /> },
  { path: "/CarouselItems/4", element: <CreatingSuccessfulCV /> },
  { path: "/CarouselItems/5", element: <ATSOptimizationBlog /> },
  { path: "/CarouselItems/6", element: <UsingKeywordsBlog /> },
  { path: "/CarouselItems/7", element: <InterviewPreparationBlog /> },
  { path: "/CarouselItems/8", element: <BehavioralInterviewTechniquesBlog /> },
  { path: "/CarouselItems/9", element: <CulturalFitAssessmentBlog /> },

  { path: "/TrendingTopics/7", element: <SwitchToITNoCoding /> },
  { path: "/CareerAdvice/:id", element: <CareerAdvice /> },
  { path: "/TheFuture", element: <TheFuture /> },
  { path: "/TheFuture/:id", element: <TheFuture /> },
  { path: "/ResumeAnalyzer", element: <ProtectedUserRoute><ResumeAnalyzer /></ProtectedUserRoute> },
  { path: "/resume-analyzer", element: <Navigate to="/ResumeAnalyzer" replace /> },
  { path: "/recruiter/resume-analyzer", element: <ProtectedRecruiterRoute><Navigate to="/recruiter/dashboard/resume-analyzer" replace /></ProtectedRecruiterRoute> },
  { path: "/refer-and-boost", element: <ProtectedUserRoute><ReferAndBoost /></ProtectedUserRoute> },
  { path: "/jobseeker-login", element: <><NoIndex /><JobseekerLogin /></> },
  { path: "/recruiter-login", element: <><NoIndex /><RecruiterLogin /></> },
  { path: "/learnerstrack-login", element: <><NoIndex /><LearnersTrackLogin /></> },
  { path: "/learnerstrack-signup", element: <><NoIndex /><LearnersTrackSignup /></> },
  { path: "/signup-choice", element: <SignupPage /> },
  { path: "/verify-email", element: <VerifyEmail /> },
  { path: "/verify-number", element: <VerifyNumber /> },
  { path: "/jobs", element: <Jobs /> },
  { path: "/jobs/:jobId", element: <JobDescription /> },
  { path: "/description", element: <JobDescription /> },
  { path: "/calendar", element: <ProtectedUserRoute><><NoIndex /><JobSeekerCalendar /></></ProtectedUserRoute> },
  { path: "/saved-jobs", element: <ProtectedUserRoute><><NoIndex /><SavedJobs /></></ProtectedUserRoute> },
  { path: "/apply/:jobId", element: <ProtectedUserRoute><><NoIndex /><MainApply /></></ProtectedUserRoute> },
  { path: "/profile", element: <ProtectedUserRoute><><NoIndex /><UserProfile /></></ProtectedUserRoute> },
  { path: "/profile/settings-policy", element: <ProtectedUserRoute><><NoIndex /><SettingsPolicy /></></ProtectedUserRoute> },
  { path: "/report-job", element: <ProtectedUserRoute><ReportJob /></ProtectedUserRoute> },
  { path: "/success", element: <ProtectedUserRoute><Success /></ProtectedUserRoute> },
  { path: "/policy/privacy-policy", element: <PrivacyPolicy /> },
  { path: "/policy/refund-policy", element: <RefundAndReturnPolicy /> },
  { path: "/policy/terms-and-conditions", element: <TermsAndConditions /> },
  { path: "/packages", element: <RecruiterPlans /> },
  { path: "/forgot-password", element: <ForgotPassword /> },
  { path: "/notifications", element: <><NoIndex /><NotificationPage /></> },
  { path: "/messages", element: <ProtectedChatRoute><><NoIndex /><MessagingPage /></></ProtectedChatRoute> },
  { path: "/reset-password/:token", element: <ResetPassword /> },
  { path: "/recruiter/signup", element: <RecruiterSignup /> },
  { path: "/description/:id", element: <JobDetail /> },
  { path: "/ProductDetailPage/:id", element: <ProductDetailPage /> },
  {
    path: "/recruiter/dashboard",
    element: <ProtectedRecruiterRoute><Suspense fallback={<PageLoader />}><RecruiterDashboard /></Suspense></ProtectedRecruiterRoute>,
    children: [
      { index: true, element: <Suspense fallback={<PageLoader />}><RequireCompany><DashboardRouter /></RequireCompany></Suspense> },
      { path: "home", element: <Suspense fallback={<PageLoader />}><RequireCompany><DashboardRouter /></RequireCompany></Suspense> },
      { path: "create-company", element: <CreateCompany /> },
      { path: "add-recruiter", element: <AddRecruiter /> },
      { path: "post-job", element: <Suspense fallback={<PageLoader />}><RequireCompany><PostJob /></RequireCompany></Suspense> },
      { path: "jobs", element: <Suspense fallback={<PageLoader />}><RequireCompany><PostedJobList /></RequireCompany></Suspense> },
      { path: "company-details", element: <CompanyDetails /> },
      { path: "applicants-list", element: <Suspense fallback={<PageLoader />}><RequireCompany><AllApplicantsList /></RequireCompany></Suspense> },
      { path: "candidate-list", element: <Suspense fallback={<PageLoader />}><RequireCompany><CandidateList /></RequireCompany></Suspense> },
      { path: "candidate-information/:id", element: <Suspense fallback={<PageLoader />}><RequireCompany><CandidateInformation /></RequireCompany></Suspense> },
      { path: "candidate-database", element: <Suspense fallback={<PageLoader />}><RequireCompany><CandidateDatabase /></RequireCompany></Suspense> },
      { path: "copilot", element: <Suspense fallback={<PageLoader />}><RequireCompany><CopilotChat /></RequireCompany></Suspense> },
      { path: "candidate-plans", element: <Suspense fallback={<PageLoader />}><RequireCompany><CandidatePlans /></RequireCompany></Suspense> },
      { path: "your-plans", element: <Suspense fallback={<PageLoader />}><RequireCompany><CurrentPlans /></RequireCompany></Suspense> },
      { path: "upgrade-plans", element: <Suspense fallback={<PageLoader />}><RequireCompany><RecruiterPlans /></RequireCompany></Suspense> },
      { path: "custom-plan-request", element: <Suspense fallback={<PageLoader />}><RequireCompany><CustomPlanRequest /></RequireCompany></Suspense> },
      {
  path: "custom-plan-requests",
  element: (
    <Suspense fallback={<PageLoader />}>
      <RequireCompany>
        <MyCustomPlanRequests />
      </RequireCompany>
    </Suspense>
  ),
},

{
  path: "custom-plan-requests/:requestId",
  element: (
    <Suspense fallback={<PageLoader />}>
      <RequireCompany>
        <CustomPlanRequestDetails />
      </RequireCompany>
    </Suspense>
  ),
},
      { path: "delete-account", element: <Suspense fallback={<PageLoader />}><RequireCompany><DeleteAccount /></RequireCompany></Suspense> },
      { path: "invite-and-earn", element: <Suspense fallback={<PageLoader />}><RequireCompany><InviteAndEarn /></RequireCompany></Suspense> },
      { path: "recruiter-list", element: <Suspense fallback={<PageLoader />}><RequireCompany><RecruiterList /></RequireCompany></Suspense> },
      { path: "recruiter-details/:recruiterId", element: <Suspense fallback={<PageLoader />}><RequireCompany><RecruitersDetails /></RequireCompany></Suspense> },
      { path: "job-details/:id", element: <Suspense fallback={<PageLoader />}><RequireCompany><JobDetail /></RequireCompany></Suspense> },
      { path: "applicants-details/:id", element: <Suspense fallback={<PageLoader />}><RequireCompany><AppliedCandidatesList /></RequireCompany></Suspense> },
      { path: "calendar", element: <Suspense fallback={<PageLoader />}><RequireCompany><RecruiterCalendar /></RequireCompany></Suspense> },
      { path: "resume-analyzer", element: <Suspense fallback={<PageLoader />}><RequireCompany><RecruiterResumeAnalyzer /></RequireCompany></Suspense> },
      { path: "applications/:jobId/:candidateId", element: <Suspense fallback={<PageLoader />}><RequireCompany><CandidateInformation /></RequireCompany></Suspense> },
    ],
  },
  { path: "/recruiter/profile", element: <ProtectedRecruiterRoute><RecruiterProfile /></ProtectedRecruiterRoute> },
  { path: "/recruiter/outreach-hub", element: <ProtectedRecruiterRoute><Suspense fallback={<PageLoader />}><OutreachHub /></Suspense></ProtectedRecruiterRoute> },
  { path: "/recruiter/add-user", element: <ProtectedRecruiterRoute><AddRecruiter /></ProtectedRecruiterRoute> },
  { path: "/digitalmarketer/login", element: <DigitalMarketerLogin /> },
  { path: "/admin/login", element: <AdminLogin /> },
  { path: "/admin/*", element: <Suspense fallback={<PageLoader />}><AdminLayout /></Suspense> },
  { path: "/campus-hiring", element: <CollegeLogin /> },
  { path: "/campus-dashboard", element: <CampusPlacementDashboard /> },
  { path: "/college/login", element: <CollegeLogin /> },
  { path: "/college/signup", element: <CollegeSignup /> },
  { path: "/student/signup", element: <StudentSignup /> },
  { path: "/college-details", element: <CollegeDetails /> },
  { path: "/courses", element: <TrainingCoursesPage /> },
  { path: "/courses/python-training", element: <PythonCoursePage /> },
  { path: "/courses/java-training", element: <JavaCoursePage /> },
  { path: "/courses/data-science-training", element: <DataSciencePage /> },
  { path: "/courses/digital-marketing-training", element: <DigitalMarketingPage /> },
  { path: "/courses/data-analytics-training", element: <DataAnalyticsPage /> },
  { path: "/courses/saleforce-training", element: <SalesforcePage /> },
  { path: "/courses/aws-devops-training", element: <AWSDevOpsCoursePage /> },
  { path: "/courses/bim-training", element: <BIMCoursePage /> },
  { path: "/courses/medical-training", element: <MedicalCodingCoursePage /> },
  { path: "/courses/sap-fico-training", element: <SAPFICOCoursePage /> },
  { path: "/courses/testing-tools-training", element: <TestingToolsCoursePage /> },
  { path: "/courses/vlsi-training", element: <VLSICoursePage /> },
  { path: "/courses/multimedia-training", element: <MultimediaCoursePage /> },
  { path: "/courses/advanced-excel-training", element: <AdvancedExcelCoursePage /> },
  { path: "/courses/autocad-training", element: <AutoCADCoursePage /> },
  { path: "/courses/revit-mep-training", element: <RevitMEPCoursePage /> },
  { path: "/courses/business-analytics-training", element: <BusinessAnalystPage /> },
  { path: "/courses/generative-AI-training", element: <GenerativeAIPage /> },
  { path: "/courses/sap-mm-training", element: <SAPMMPage /> },
  { path: "/courses/cyber-security-training", element: <CyberSecurityPage /> },
  { path: "/courses/pmp-training", element: <PMPPage /> },
  { path: "*", element: <PageNotFound /> },
]);

function App() {
  const dispatch = useDispatch();

  useEffect(() => {
    const t = setTimeout(() => {
      const token =
        localStorage.getItem("token") || sessionStorage.getItem("token");
      if (!token) {
        startTransition(() => dispatch(setUser(null)));
        return;
      }
      API
        .get("/v1/user/me")
        .then((res) => {
          if (res.data.success) {
            startTransition(() => dispatch(setUser(res.data.user)));
          }
        })
        .catch((error) => {
          if (error?.response?.status === 401) {
            localStorage.removeItem("token");
          sessionStorage.removeItem("token");
            startTransition(() => dispatch(setUser(null)));
          }
        });
    }, 800);
    return () => clearTimeout(t);
  }, [dispatch]);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.getRegistrations().then((registrations) => {
        registrations.forEach((r) => r.unregister());
      });
    }
  }, []);

  return (
    <div className="min-h-screen bg-white dark:bg-gray-950 transition-colors duration-300">
      <JobDetailsProvider>
        <NotificationProvider>
          <MessageProvider>
            <Suspense fallback={null}>
              <RouterProvider router={appRouter} />
            </Suspense>
            {/* WhatsApp support widget intentionally disabled. */}
            {/* <WhatsAppFloat /> */}
            <JobseekerChatbot />
            <RecruiterChatbot />
          </MessageProvider>
        </NotificationProvider>
      </JobDetailsProvider>

      {/* ✅ Toaster at bottom-left */}
      <Toaster
        position="bottom-left"
        reverseOrder={false}
        gutter={8}
        toastOptions={{
          duration: 4000,
          style: {
            fontSize: '14px',
            borderRadius: '10px',
            background: '#fff',
            color: '#333',
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
          },
          success: {
            style: {
              background: '#10b981',
              color: '#fff',
            },
          },
          error: {
            style: {
              background: '#ef4444',
              color: '#fff',
            },
          },
        }}
      />
    </div>
  );
}

export default App;

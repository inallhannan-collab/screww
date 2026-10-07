import Layout from "@/components/Layout";
import SignupTermsView from "@/components/SignupTermsView";
import { Link } from "react-router-dom";
import { ArrowLeft, Shield } from "lucide-react";

const Terms = () => {
  return (
    <Layout>
      <div className="bg-gray-50 min-h-screen py-10">
        <div className="container max-w-4xl mx-auto px-4">
          <div className="mb-6 flex items-center justify-between">
            <Link
              to="/auth?mode=signup"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-gray-900 transition-colors"
            >
              <ArrowLeft className="h-4 w-4" /> Go to Sign Up
            </Link>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-primary bg-primary/10 px-3 py-1 rounded-full">
              <Shield className="h-3.5 w-3.5" /> Official Platform Terms
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 sm:p-8">
            <SignupTermsView
              standalone={true}
              onBack={() => window.history.back()}
              onAccept={() => {
                window.location.href = "/auth?mode=signup";
              }}
            />
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default Terms;

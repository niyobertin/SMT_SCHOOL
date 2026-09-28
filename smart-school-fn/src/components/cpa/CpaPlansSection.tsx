import { useEffect, useState } from "react";
import { Award, Check } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import api from "../../redux/api/api";
import { LoginRequestModal } from "../RequestModal";

export interface CpaPlan {
  id: string;
  slug: string;
  name: string;
  description: string;
  price: number;
  currency: string;
  modules: string[];
}

export const CpaPlansSection = ({ compact = false }: { compact?: boolean }) => {
  const navigate = useNavigate();
  const [plans, setPlans] = useState<CpaPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loginOpen, setLoginOpen] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get("/cpa-plans")
      .then((response) => {
        if (active) setPlans(response.data.data || []);
      })
      .catch(() => {
        if (active) setError("CPA plans could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const choosePlan = (plan: CpaPlan) => {
    const token = localStorage.getItem("accessToken");
    if (!token) {
      setLoginOpen(true);
      return;
    }
    navigate(`/payment-flow/0/365?mode=cpa&plan=${plan.slug}`);
  };

  return (
    <section className={compact ? "" : "py-8"}>
      <div className="text-center mb-8">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-[#1a7ea5]/5 rounded-full text-[#1a7ea5] text-[10px] font-bold uppercase tracking-widest mb-4 border border-[#1a7ea5]/10">
          CPA Rwanda
        </div>
        <h2 className="text-2xl md:text-4xl font-bold text-slate-900 uppercase tracking-tight">
          CPA Specialized Plans
        </h2>
      </div>

      {loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map((item) => (
            <div key={item} className="h-64 rounded-3xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      )}

      {error && !loading && (
        <p className="text-center text-sm text-red-600 font-medium">{error}</p>
      )}

      {!loading && !error && plans.length === 0 && (
        <p className="text-center text-sm text-slate-500">No CPA plans are available right now.</p>
      )}

      {!loading && plans.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {plans.map((plan, index) => (
            <motion.article
              key={plan.id}
              className="bg-white rounded-3xl p-6 border border-slate-100 shadow-[0_20px_50px_rgba(0,0,0,0.04)] flex flex-col"
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: index * 0.05 }}
            >
              <div className="flex items-start justify-between gap-3 mb-4">
                <h3 className="text-lg font-bold text-slate-900 leading-tight">{plan.name}</h3>
                <div className="w-10 h-10 bg-[#6cb9cc]/10 rounded-2xl flex items-center justify-center text-[#1a7ea5] shrink-0">
                  <Award size={20} />
                </div>
              </div>
              <p className="text-3xl font-black text-[#1a7ea5]">
                {plan.price.toLocaleString()} <span className="text-sm font-bold text-slate-400">{plan.currency}</span>
              </p>
              <p className="text-sm text-slate-500 mt-3 mb-4 leading-relaxed">{plan.description}</p>
              <ul className="space-y-2 mb-6 flex-1">
                {plan.modules.slice(0, compact ? 3 : plan.modules.length).map((module) => (
                  <li key={module} className="flex items-start gap-2 text-[13px] text-slate-600">
                    <Check size={14} className="text-[#1a7ea5] mt-0.5 shrink-0" />
                    <span>{module}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => choosePlan(plan)}
                className="w-full py-3 rounded-full bg-[#1a7ea5] text-white text-[12px] font-black uppercase tracking-widest hover:bg-[#156d8f]"
              >
                Choose Plan
              </button>
            </motion.article>
          ))}
        </div>
      )}

      <LoginRequestModal
        isOpen={loginOpen}
        onClose={() => setLoginOpen(false)}
        onContinue={() => navigate("/login")}
        featureName="CPA plan payment"
      />
    </section>
  );
};

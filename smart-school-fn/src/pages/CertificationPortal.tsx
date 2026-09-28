import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Award, BookOpen } from "lucide-react";
import api from "../redux/api/api";

export const CertificationPortal = () => {
  const [courses, setCourses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/courses?published=true&certification=true&limit=100")
      .then((res) => setCourses(res.data.data?.courses || []))
      .catch((err) => setError(err.response?.data?.message || "Could not load certification courses"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-10">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#1a7ea5]">Certification</p>
        <h1 className="text-3xl md:text-4xl font-bold text-slate-900 mt-2">Certification Portal</h1>
        <p className="text-slate-500 mt-2 max-w-2xl">Courses marked as certification programs. Enroll, complete the learning, pass the exam, then download your certificate.</p>
      </div>

      {loading && <div className="h-40 rounded-3xl bg-slate-100 animate-pulse" />}
      {error && <p className="text-red-600 text-sm">{error}</p>}
      {!loading && !error && courses.length === 0 && (
        <div className="border border-dashed border-slate-200 rounded-3xl p-12 text-center">
          <Award className="mx-auto text-slate-300 mb-3" />
          <p className="font-bold text-slate-800">No certification courses yet</p>
          <p className="text-sm text-slate-500 mt-1">Published courses with certification enabled will appear here.</p>
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {courses.map((course) => (
          <Link key={course.id} to={`/courses/${course.id}/lessons`} className="bg-white border border-slate-100 rounded-3xl p-6 hover:shadow-lg transition">
            <div className="flex items-center justify-between mb-4">
              <BookOpen className="text-[#1a7ea5]" size={20} />
              <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-700 bg-emerald-50 px-2 py-1 rounded-full">
                {String(course.type).toLowerCase() === "paid" ? "Paid" : "Free"}
              </span>
            </div>
            <h2 className="text-lg font-bold text-slate-900">{course.title}</h2>
            <p className="text-sm text-slate-500 mt-2 line-clamp-3">{course.shortDescription || course.description}</p>
            <p className="text-xs text-slate-400 mt-4">{course.category?.name}</p>
          </Link>
        ))}
      </div>
    </div>
  );
};

// \0rolldown/runtime.js
var o = Object.create, c = Object.defineProperty, g = Object.getOwnPropertyDescriptor, ee = Object.getOwnPropertyNames, i = Object.getPrototypeOf, a = Object.prototype.hasOwnProperty, e = (e, t) => () => (t || (e((t = { exports: {} }).exports, t, t.exports), e = null), t.exports), s = (e, t, n, r) => {
	if (t && typeof t == "object" || typeof t == "function") for (let i of ee(t)) !a.call(e, i) && i !== n && (r = g(t, i), c(e, i, {
		get: r && r.get && !r.configurable ? r.get : () => t[i],
		enumerable: !r || r.enumerable
	}));
	return e;
}, t = (e, t, n) => (n = e == null ? {} : o(i(e)), s(t || !e || !e.__esModule || !a.call(e, "default") ? c(n, "default", {
	value: e,
	enumerable: !0
}) : n, e)), 
// node_modules/react/cjs/react.production.js
l = /* @__PURE__ */ e(((e) => {
	var t = Symbol.for("react.transitional.element"), n = Symbol.for("react.portal"), r = Symbol.for("react.fragment"), i = Symbol.for("react.strict_mode"), a = Symbol.for("react.profiler"), o = Symbol.for("react.consumer"), s = Symbol.for("react.context"), c = Symbol.for("react.forward_ref"), l = Symbol.for("react.suspense"), u = Symbol.for("react.memo"), d = Symbol.for("react.lazy"), f = Symbol.for("react.activity"), p = Symbol.for("react.view_transition"), m = Symbol.iterator, h = {
		isMounted: function() {
			return !1;
		},
		enqueueForceUpdate: function() {},
		enqueueReplaceState: function() {},
		enqueueSetState: function() {}
	}, g = Object.assign, _ = {};
	function v(e, t, n) {
		this.props = e, this.context = t, this.refs = _, this.updater = n || h;
	}
	function y() {}
	v.prototype.isReactComponent = {}, v.prototype.setState = function(e, t) {
		if (typeof e != "object" && typeof e != "function" && e != null) throw Error("takes an object of state variables to update or a function which returns an object of state variables.");
		this.updater.enqueueSetState(this, e, t, "setState");
	}, v.prototype.forceUpdate = function(e) {
		this.updater.enqueueForceUpdate(this, e, "forceUpdate");
	}, y.prototype = v.prototype;
	function b(e, t, n) {
		this.props = e, this.context = t, this.refs = _, this.updater = n || h;
	}
	var x = b.prototype = new y();
	x.constructor = b, g(x, v.prototype), x.isPureReactComponent = !0;
	var S = Array.isArray;
	function C() {}
	var w = {
		H: null,
		A: null,
		T: null,
		S: null
	}, T = Object.prototype.hasOwnProperty;
	function E(e, n, r) {
		var i = r.ref;
		return {
			$$typeof: t,
			type: e,
			key: n,
			ref: i === void 0 ? null : i,
			props: r
		};
	}
	function D(e) {
		return typeof e == "object" && !!e && e.$$typeof === t;
	}
	var O = /\/+/g;
	function k(e, t) {
		return typeof e == "object" && e && e.key != null ? function(e) {
			var t = {
				"=": "=0",
				":": "=2"
			};
			return "$" + e.replace(/[=:]/g, function(e) {
				return t[e];
			});
		}("" + e.key) : t.toString(36);
	}
	function A(e, r, i, a, o) {
		var s = typeof e;
		(s === "undefined" || s === "boolean") && (e = null);
		var c = !1;
		if (e === null) c = !0;
		else switch (s) {
			case "bigint":
			case "string":
			case "number":
				c = !0;
				break;
			case "object": switch (e.$$typeof) {
				case t:
				case n:
					c = !0;
					break;
				case d: return c = e._init, A(c(e._payload), r, i, a, o);
			}
		}
		if (c) return o = o(e), c = a === "" ? "." + k(e, 0) : a, S(o) ? (i = "", c != null && (i = c.replace(O, "$&/") + "/"), A(o, r, i, "", function(e) {
			return e;
		})) : o != null && (D(o) && (o = function(e, t) {
			return E(e.type, t, e.props);
		}(o, i + (o.key == null || e && e.key === o.key ? "" : ("" + o.key).replace(O, "$&/") + "/") + c)), r.push(o)), 1;
		c = 0;
		var l = a === "" ? "." : a + ":";
		if (S(e)) for (var u = 0; u < e.length; u++) a = e[u], s = l + k(a, u), c += A(a, r, i, s, o);
		else if (typeof (u = function(e) {
			return typeof e != "object" || !e ? null : typeof (e = m && e[m] || e["@@iterator"]) == "function" ? e : null;
		}(e)) == "function") for (e = u.call(e), u = 0; !(a = e.next()).done;) a = a.value, s = l + k(a, u++), c += A(a, r, i, s, o);
		else if (s === "object") {
			if (typeof e.then == "function") return A(function(e) {
				switch (e.status) {
					case "fulfilled": return e.value;
					case "rejected": throw e.reason;
					default: switch (typeof e.status == "string" ? e.then(C, C) : (e.status = "pending", e.then(function(t) {
						e.status === "pending" && (e.status = "fulfilled", e.value = t);
					}, function(t) {
						e.status === "pending" && (e.status = "rejected", e.reason = t);
					})), e.status) {
						case "fulfilled": return e.value;
						case "rejected": throw e.reason;
					}
				}
				throw e;
			}(e), r, i, a, o);
			throw r = String(e), Error("Objects are not valid as a React child (found: " + (r === "[object Object]" ? "object with keys {" + Object.keys(e).join(", ") + "}" : r) + "). If you meant to render a collection of children, use an array instead.");
		}
		return c;
	}
	function ee(e, t, n) {
		if (e == null) return e;
		var r = [], i = 0;
		return A(e, r, "", "", function(e) {
			return t.call(n, e, i++);
		}), r;
	}
	function j(e) {
		if (e._status === -1) {
			var t = (0, e._result)();
			t.then(function(n) {
				(e._status === 0 || e._status === -1) && (e._status = 1, e._result = n, t.status === void 0 && (t.status = "fulfilled", t.value = n));
			}, function(n) {
				(e._status === 0 || e._status === -1) && (e._status = 2, e._result = n, t.status === void 0 && (t.status = "rejected", t.reason = n));
			}), e._status === -1 && (e._status = 0, e._result = t);
		}
		if (e._status === 1) return e._result.default;
		throw e._result;
	}
	var M = typeof reportError == "function" ? reportError : function(e) {
		if (typeof window == "object" && typeof window.ErrorEvent == "function") {
			var t = new window.ErrorEvent("error", {
				bubbles: !0,
				cancelable: !0,
				message: typeof e == "object" && e && typeof e.message == "string" ? String(e.message) : String(e),
				error: e
			});
			if (!window.dispatchEvent(t)) return;
		} else if (typeof process == "object" && typeof process.emit == "function") {
			process.emit("uncaughtException", e);
			return;
		}
		console.error(e);
	};
	function N(e) {
		var t = w.T, n = {};
		n.types = t === null ? null : t.types, w.T = n;
		try {
			var r = e(), i = w.S;
			i !== null && i(n, r), typeof r == "object" && r && typeof r.then == "function" && r.then(C, M);
		} catch (e) {
			M(e);
		} finally {
			t !== null && n.types !== null && (t.types = n.types), w.T = t;
		}
	}
	function te(e) {
		var t = w.T;
		if (t !== null) {
			var n = t.types;
			n === null ? t.types = [e] : n.indexOf(e) === -1 && n.push(e);
		} else N(te.bind(null, e));
	}
	var P = {
		map: ee,
		forEach: function(e, t, n) {
			ee(e, function() {
				t.apply(this, arguments);
			}, n);
		},
		count: function(e) {
			var t = 0;
			return ee(e, function() {
				t++;
			}), t;
		},
		toArray: function(e) {
			return ee(e, function(e) {
				return e;
			}) || [];
		},
		only: function(e) {
			if (!D(e)) throw Error("React.Children.only expected to receive a single React element child.");
			return e;
		}
	};
	e.Activity = f, e.Children = P, e.Component = v, e.Fragment = r, e.Profiler = a, e.PureComponent = b, e.StrictMode = i, e.Suspense = l, e.ViewTransition = p, e.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE = w, e.__COMPILER_RUNTIME = {
		__proto__: null,
		c: function(e) {
			return w.H.useMemoCache(e);
		}
	}, e.addTransitionType = te, e.cache = function(e) {
		return function() {
			return e.apply(null, arguments);
		};
	}, e.cacheSignal = function() {
		return null;
	}, e.cloneElement = function(e, t, n) {
		if (e == null) throw Error("The argument must be a React element, but you passed " + e + ".");
		var r = g({}, e.props), i = e.key;
		if (t != null) for (a in t.key !== void 0 && (i = "" + t.key), t) !T.call(t, a) || a === "key" || a === "__self" || a === "__source" || a === "ref" && t.ref === void 0 || (r[a] = t[a]);
		var a = arguments.length - 2;
		if (a === 1) r.children = n;
		else if (1 < a) {
			for (var o = Array(a), s = 0; s < a; s++) o[s] = arguments[s + 2];
			r.children = o;
		}
		return E(e.type, i, r);
	}, e.createContext = function(e) {
		return e = {
			$$typeof: s,
			_currentValue: e,
			_currentValue2: e,
			_threadCount: 0,
			Provider: null,
			Consumer: null
		}, e.Provider = e, e.Consumer = {
			$$typeof: o,
			_context: e
		}, e;
	}, e.createElement = function(e, t, n) {
		var r, i = {}, a = null;
		if (t != null) for (r in t.key !== void 0 && (a = "" + t.key), t) T.call(t, r) && r !== "key" && r !== "__self" && r !== "__source" && (i[r] = t[r]);
		var o = arguments.length - 2;
		if (o === 1) i.children = n;
		else if (1 < o) {
			for (var s = Array(o), c = 0; c < o; c++) s[c] = arguments[c + 2];
			i.children = s;
		}
		if (e && e.defaultProps) for (r in o = e.defaultProps) i[r] === void 0 && (i[r] = o[r]);
		return E(e, a, i);
	}, e.createRef = function() {
		return { current: null };
	}, e.forwardRef = function(e) {
		return {
			$$typeof: c,
			render: e
		};
	}, e.isValidElement = D, e.lazy = function(e) {
		return {
			$$typeof: d,
			_payload: {
				_status: -1,
				_result: e
			},
			_init: j
		};
	}, e.memo = function(e, t) {
		return {
			$$typeof: u,
			type: e,
			compare: t === void 0 ? null : t
		};
	}, e.startTransition = N, e.unstable_useCacheRefresh = function() {
		return w.H.useCacheRefresh();
	}, e.use = function(e) {
		return w.H.use(e);
	}, e.useActionState = function(e, t, n) {
		return w.H.useActionState(e, t, n);
	}, e.useCallback = function(e, t) {
		return w.H.useCallback(e, t);
	}, e.useContext = function(e) {
		return w.H.useContext(e);
	}, e.useDebugValue = function() {}, e.useDeferredValue = function(e, t) {
		return w.H.useDeferredValue(e, t);
	}, e.useEffect = function(e, t) {
		return w.H.useEffect(e, t);
	}, e.useEffectEvent = function(e) {
		return w.H.useEffectEvent(e);
	}, e.useId = function() {
		return w.H.useId();
	}, e.useImperativeHandle = function(e, t, n) {
		return w.H.useImperativeHandle(e, t, n);
	}, e.useInsertionEffect = function(e, t) {
		return w.H.useInsertionEffect(e, t);
	}, e.useLayoutEffect = function(e, t) {
		return w.H.useLayoutEffect(e, t);
	}, e.useMemo = function(e, t) {
		return w.H.useMemo(e, t);
	}, e.useOptimistic = function(e, t) {
		return w.H.useOptimistic(e, t);
	}, e.useReducer = function(e, t, n) {
		return w.H.useReducer(e, t, n);
	}, e.useRef = function(e) {
		return w.H.useRef(e);
	}, e.useState = function(e) {
		return w.H.useState(e);
	}, e.useSyncExternalStore = function(e, t, n) {
		return w.H.useSyncExternalStore(e, t, n);
	}, e.useTransition = function() {
		return w.H.useTransition();
	}, e.version = "19.3.1";
})), 
// node_modules/react/index.js
u = /* @__PURE__ */ e(((e, t) => {
	t.exports = l();
})), 
// node_modules/scheduler/cjs/scheduler.production.js
d = /* @__PURE__ */ e(((e) => {
	function t(e, t) {
		var n = e.length;
		for (e.push(t); 0 < n;) {
			var r = n - 1 >>> 1, a = e[r];
			if (0 < i(a, t)) e[r] = t, e[n] = a, n = r;
			else break;
		}
	}
	function n(e) {
		return e.length === 0 ? null : e[0];
	}
	function r(e) {
		if (e.length === 0) return null;
		var t = e[0], n = e.pop();
		if (n !== t) {
			e[0] = n;
			for (var r = 0, a = e.length, o = a >>> 1; r < o;) {
				var s = 2 * (r + 1) - 1, c = e[s], l = s + 1, u = e[l];
				if (0 > i(c, n)) l < a && 0 > i(u, c) ? (e[r] = u, e[l] = n, r = l) : (e[r] = c, e[s] = n, r = s);
				else if (l < a && 0 > i(u, n)) e[r] = u, e[l] = n, r = l;
				else break;
			}
		}
		return t;
	}
	function i(e, t) {
		var n = e.sortIndex - t.sortIndex;
		return n === 0 ? e.id - t.id : n;
	}
	if (e.unstable_now = void 0, typeof performance == "object" && typeof performance.now == "function") {
		var a = performance;
		e.unstable_now = function() {
			return a.now();
		};
	} else {
		var o = Date, s = o.now();
		e.unstable_now = function() {
			return o.now() - s;
		};
	}
	var c = [], l = [], u = 1, d = null, f = 3, p = !1, m = !1, h = !1, g = !1, _ = typeof setTimeout == "function" ? setTimeout : null, v = typeof clearTimeout == "function" ? clearTimeout : null, y = typeof setImmediate < "u" ? setImmediate : null;
	function b(e) {
		for (var i = n(l); i !== null;) {
			if (i.callback === null) r(l);
			else if (i.startTime <= e) r(l), i.sortIndex = i.expirationTime, t(c, i);
			else break;
			i = n(l);
		}
	}
	function x(e) {
		if (h = !1, b(e), !m) {
			if (n(c) !== null) m = !0, S || (S = !0, O());
			else {
				var t = n(l);
				t !== null && ee(x, t.startTime - e);
			}
		}
	}
	var S = !1, C = -1, w = 5, T = -1;
	function E() {
		return g ? !0 : !(e.unstable_now() - T < w);
	}
	function D() {
		if (g = !1, S) {
			var t = e.unstable_now();
			T = t;
			var i = !0;
			try {
				e: {
					m = !1, h && (h = !1, v(C), C = -1), p = !0;
					var a = f;
					try {
						t: {
							for (b(t), d = n(c); d !== null && !(d.expirationTime > t && E());) {
								var o = d.callback;
								if (typeof o == "function") {
									d.callback = null, f = d.priorityLevel;
									var s = o(d.expirationTime <= t);
									if (t = e.unstable_now(), typeof s == "function") {
										d.callback = s, b(t), i = !0;
										break t;
									}
									d === n(c) && r(c), b(t);
								} else r(c);
								d = n(c);
							}
							if (d !== null) i = !0;
							else {
								var u = n(l);
								u !== null && ee(x, u.startTime - t), i = !1;
							}
						}
						break e;
					} finally {
						d = null, f = a, p = !1;
					}
					i = void 0;
				}
			} finally {
				i ? O() : S = !1;
			}
		}
	}
	var O;
	if (typeof y == "function") O = function() {
		y(D);
	};
	else if (typeof MessageChannel < "u") {
		var k = new MessageChannel(), A = k.port2;
		k.port1.onmessage = D, O = function() {
			A.postMessage(null);
		};
	} else O = function() {
		_(D, 0);
	};
	function ee(t, n) {
		C = _(function() {
			t(e.unstable_now());
		}, n);
	}
	e.unstable_IdlePriority = 5, e.unstable_ImmediatePriority = 1, e.unstable_LowPriority = 4, e.unstable_NormalPriority = 3, e.unstable_Profiling = null, e.unstable_UserBlockingPriority = 2, e.unstable_cancelCallback = function(e) {
		e.callback = null;
	}, e.unstable_forceFrameRate = function(e) {
		0 > e || 125 < e ? console.error("forceFrameRate takes a positive int between 0 and 125, forcing frame rates higher than 125 fps is not supported") : w = 0 < e ? Math.floor(1e3 / e) : 5;
	}, e.unstable_getCurrentPriorityLevel = function() {
		return f;
	}, e.unstable_next = function(e) {
		switch (f) {
			case 1:
			case 2:
			case 3:
				var t = 3;
				break;
			default: t = f;
		}
		var n = f;
		f = t;
		try {
			return e();
		} finally {
			f = n;
		}
	}, e.unstable_requestPaint = function() {
		g = !0;
	}, e.unstable_runWithPriority = function(e, t) {
		switch (e) {
			case 1:
			case 2:
			case 3:
			case 4:
			case 5: break;
			default: e = 3;
		}
		var n = f;
		f = e;
		try {
			return t();
		} finally {
			f = n;
		}
	}, e.unstable_scheduleCallback = function(r, i, a) {
		var o = e.unstable_now();
		switch (typeof a == "object" && a ? (a = a.delay, a = typeof a == "number" && 0 < a ? o + a : o) : a = o, r) {
			case 1:
				var s = -1;
				break;
			case 2:
				s = 250;
				break;
			case 5:
				s = 0x3fffffff;
				break;
			case 4:
				s = 1e4;
				break;
			default: s = 5e3;
		}
		return s = a + s, r = {
			id: u++,
			callback: i,
			priorityLevel: r,
			startTime: a,
			expirationTime: s,
			sortIndex: -1
		}, a > o ? (r.sortIndex = a, t(l, r), n(c) === null && r === n(l) && (h ? (v(C), C = -1) : h = !0, ee(x, a - o))) : (r.sortIndex = s, t(c, r), m || p || (m = !0, S || (S = !0, O()))), r;
	}, e.unstable_shouldYield = E, e.unstable_wrapCallback = function(e) {
		var t = f;
		return function() {
			var n = f;
			f = t;
			try {
				return e.apply(this, arguments);
			} finally {
				f = n;
			}
		};
	};
})), 
// node_modules/scheduler/index.js
f = /* @__PURE__ */ e(((e, t) => {
	t.exports = d();
})), 
// node_modules/react-dom/cjs/react-dom.production.js
p = /* @__PURE__ */ e(((e) => {
	var t = u();
	function n(e) {
		var t = "https://react.dev/errors/" + e;
		if (1 < arguments.length) {
			t += "?args[]=" + encodeURIComponent(arguments[1]);
			for (var n = 2; n < arguments.length; n++) t += "&args[]=" + encodeURIComponent(arguments[n]);
		}
		return "Minified React error #" + e + "; visit " + t + " for the full message or use the non-minified dev environment for full errors and additional helpful warnings.";
	}
	function r() {}
	var i = {
		d: {
			f: r,
			r: function() {
				throw Error(n(522));
			},
			D: r,
			C: r,
			L: r,
			m: r,
			X: r,
			S: r,
			M: r
		},
		p: 0,
		findDOMNode: null
	}, a = Symbol.for("react.portal"), o = Symbol.for("react.recoverable"), s = Symbol.for("react.optimistic_key"), c = t.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
	function l(e, t) {
		if (e === "font") return "";
		if (typeof t == "string") return t === "use-credentials" ? t : "";
	}
	e.__DOM_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE = i, e.browser = function(e) {
		return {
			$$typeof: o,
			_reason: e
		};
	}, e.createPortal = function(e, t) {
		var r = 2 < arguments.length && arguments[2] !== void 0 ? arguments[2] : null;
		if (!t || t.nodeType !== 1 && t.nodeType !== 9 && t.nodeType !== 11) throw Error(n(299));
		return function(e, t, n) {
			var r = 3 < arguments.length && arguments[3] !== void 0 ? arguments[3] : null;
			return {
				$$typeof: a,
				key: r == null ? null : r === s ? s : "" + r,
				children: e,
				containerInfo: t,
				implementation: n
			};
		}(e, t, null, r);
	}, e.flushSync = function(e) {
		var t = c.T, n = i.p;
		try {
			if (c.T = null, i.p = 2, e) return e();
		} finally {
			c.T = t, i.p = n, i.d.f();
		}
	}, e.preconnect = function(e, t) {
		typeof e == "string" && (t ? (t = t.crossOrigin, t = typeof t == "string" ? t === "use-credentials" ? t : "" : void 0) : t = null, i.d.C(e, t));
	}, e.prefetchDNS = function(e) {
		typeof e == "string" && i.d.D(e);
	}, e.preinit = function(e, t) {
		if (typeof e == "string" && t && typeof t.as == "string") {
			var n = t.as, r = l(n, t.crossOrigin), a = typeof t.integrity == "string" ? t.integrity : void 0, o = typeof t.fetchPriority == "string" ? t.fetchPriority : void 0;
			n === "style" ? i.d.S(e, typeof t.precedence == "string" ? t.precedence : void 0, {
				crossOrigin: r,
				integrity: a,
				fetchPriority: o
			}) : n === "script" && i.d.X(e, {
				crossOrigin: r,
				integrity: a,
				fetchPriority: o,
				nonce: typeof t.nonce == "string" ? t.nonce : void 0
			});
		}
	}, e.preinitModule = function(e, t) {
		if (typeof e == "string") {
			if (typeof t == "object" && t) {
				if (t.as == null || t.as === "script") {
					var n = l(t.as, t.crossOrigin);
					i.d.M(e, {
						crossOrigin: n,
						integrity: typeof t.integrity == "string" ? t.integrity : void 0,
						nonce: typeof t.nonce == "string" ? t.nonce : void 0,
						fetchPriority: typeof t.fetchPriority == "string" ? t.fetchPriority : void 0
					});
				}
			} else t ?? i.d.M(e);
		}
	}, e.preload = function(e, t) {
		if (typeof e == "string" && typeof t == "object" && t && typeof t.as == "string") {
			var n = t.as, r = l(n, t.crossOrigin);
			i.d.L(e, n, {
				crossOrigin: r,
				integrity: typeof t.integrity == "string" ? t.integrity : void 0,
				nonce: typeof t.nonce == "string" ? t.nonce : void 0,
				type: typeof t.type == "string" ? t.type : void 0,
				fetchPriority: typeof t.fetchPriority == "string" ? t.fetchPriority : void 0,
				referrerPolicy: typeof t.referrerPolicy == "string" ? t.referrerPolicy : void 0,
				imageSrcSet: typeof t.imageSrcSet == "string" ? t.imageSrcSet : void 0,
				imageSizes: typeof t.imageSizes == "string" ? t.imageSizes : void 0,
				media: typeof t.media == "string" ? t.media : void 0
			});
		}
	}, e.preloadModule = function(e, t) {
		if (typeof e == "string") {
			if (t) {
				var n = l(t.as, t.crossOrigin);
				i.d.m(e, {
					as: typeof t.as == "string" && t.as !== "script" ? t.as : void 0,
					crossOrigin: n,
					integrity: typeof t.integrity == "string" ? t.integrity : void 0,
					nonce: typeof t.nonce == "string" ? t.nonce : void 0,
					fetchPriority: typeof t.fetchPriority == "string" ? t.fetchPriority : void 0
				});
			} else i.d.m(e);
		}
	}, e.requestFormReset = function(e) {
		i.d.r(e);
	}, e.unstable_batchedUpdates = function(e, t) {
		return e(t);
	}, e.useFormState = function(e, t, n) {
		return c.H.useFormState(e, t, n);
	}, e.useFormStatus = function() {
		return c.H.useHostTransitionStatus();
	}, e.version = "19.3.1";
})), 
// node_modules/react-dom/index.js
m = /* @__PURE__ */ e(((e, t) => {
	function n() {
		if (typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ < "u" && typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE == "function") try {
			__REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE(n);
		} catch (e) {
			console.error(e);
		}
	}
	n(), t.exports = p();
})), 
// node_modules/react-dom/cjs/react-dom-client.production.js
h = /* @__PURE__ */ e(((e) => {
	var t = f(), n = u(), r = m();
	function i(e) {
		var t = "https://react.dev/errors/" + e;
		if (1 < arguments.length) {
			t += "?args[]=" + encodeURIComponent(arguments[1]);
			for (var n = 2; n < arguments.length; n++) t += "&args[]=" + encodeURIComponent(arguments[n]);
		}
		return "Minified React error #" + e + "; visit " + t + " for the full message or use the non-minified dev environment for full errors and additional helpful warnings.";
	}
	function a(e) {
		for (var t = e, n = t; n && !n.alternate;) (t = n).flags & 4098 && (e = t.return), n = t.return;
		for (; t.return;) t = t.return;
		return t.tag === 3 ? e : null;
	}
	function o(e) {
		if (e.tag === 13) {
			var t = e.memoizedState;
			if (t === null && (e = e.alternate) !== null && (t = e.memoizedState), t !== null) return t.dehydrated;
		}
		return null;
	}
	function s(e) {
		if (e.tag === 31) {
			var t = e.memoizedState;
			if (t === null && (e = e.alternate) !== null && (t = e.memoizedState), t !== null) return t.dehydrated;
		}
		return null;
	}
	function c(e) {
		if (a(e) !== e) throw Error(i(188));
	}
	function l(e) {
		var t = e.tag;
		if (t === 5 || t === 26 || t === 27 || t === 6) return e;
		for (e = e.child; e !== null;) {
			if ((t = l(e)) !== null) return t;
			e = e.sibling;
		}
		return null;
	}
	function d(e, t, n, r, i, a) {
		for (; e !== null;) {
			if ((e.tag === 5 || e.tag === 27 || e.tag === 6) && n(e, r, i, a) || (e.tag !== 22 || e.memoizedState === null) && (t || e.tag !== 5 && e.tag !== 27) && d(e.child, t, n, r, i, a)) return !0;
			e = e.sibling;
		}
		return !1;
	}
	function p(e) {
		for (e = e.return; e !== null;) {
			if (e.tag === 3 || e.tag === 5 || e.tag === 27) return e;
			e = e.return;
		}
		return null;
	}
	function h(e) {
		var t = !1;
		for (e = e.return; e !== null && (e.tag === 4 && (t = !0), e.tag !== 3 && e.tag !== 5 && e.tag !== 27);) e = e.return;
		return t;
	}
	function g(e) {
		var t = [null, null], n = p(e);
		return n === null || _(t, e, n.child, { foundSelf: !1 }), t;
	}
	function _(e, t, n, r) {
		for (; n !== null;) {
			if (n === t) r.foundSelf = !0;
			else if (n.tag === 5 || n.tag === 27 || n.tag === 6) {
				if (r.foundSelf) return e[1] = n, !0;
				e[0] = n;
			} else if ((n.tag !== 22 || n.memoizedState === null) && _(e, t, n.child, r)) return !0;
			n = n.sibling;
		}
		return !1;
	}
	function v(e) {
		switch (e.tag) {
			case 5:
			case 27:
			case 6: return e.stateNode;
			case 3: return e.stateNode.containerInfo;
			default: throw Error(i(559));
		}
	}
	var y = null, b = null;
	function x(e, t, n) {
		return e === n || e === t && (y = e, !0);
	}
	function S(e, t, n) {
		return e === n ? (b = e, !1) : e === t && (b !== null && (y = e), !0);
	}
	function C(e) {
		if (e === null) return null;
		do
			e = e === null ? null : e.return;
		while (e && e.tag !== 5 && e.tag !== 27 && e.tag !== 3);
		return e || null;
	}
	function w(e, t, n) {
		for (var r = 0, i = e; i; i = n(i)) r++;
		i = 0;
		for (var a = t; a; a = n(a)) i++;
		for (; 0 < r - i;) e = n(e), r--;
		for (; 0 < i - r;) t = n(t), i--;
		for (; r--;) {
			if (e === t || t !== null && e === t.alternate) return e;
			e = n(e), t = n(t);
		}
		return null;
	}
	var T = Object.assign, E = Symbol.for("react.element"), D = Symbol.for("react.transitional.element"), O = Symbol.for("react.portal"), k = Symbol.for("react.fragment"), A = Symbol.for("react.strict_mode"), ee = Symbol.for("react.profiler"), j = Symbol.for("react.consumer"), M = Symbol.for("react.context"), N = Symbol.for("react.forward_ref"), te = Symbol.for("react.suspense"), P = Symbol.for("react.suspense_list"), ne = Symbol.for("react.memo"), F = Symbol.for("react.lazy"), I = Symbol.for("react.activity"), re = Symbol.for("react.legacy_hidden"), ie = Symbol.for("react.memo_cache_sentinel"), ae = Symbol.for("react.view_transition"), oe = Symbol.for("react.recoverable"), se = Symbol.iterator;
	function ce(e) {
		return typeof e != "object" || !e ? null : typeof (e = se && e[se] || e["@@iterator"]) == "function" ? e : null;
	}
	var le = Symbol.for("react.client.reference");
	function ue(e) {
		if (e == null) return null;
		if (typeof e == "function") return e.$$typeof === le ? null : e.displayName || e.name || null;
		if (typeof e == "string") return e;
		switch (e) {
			case k: return "Fragment";
			case ee: return "Profiler";
			case A: return "StrictMode";
			case te: return "Suspense";
			case P: return "SuspenseList";
			case I: return "Activity";
			case ae: return "ViewTransition";
		}
		if (typeof e == "object") switch (e.$$typeof) {
			case O: return "Portal";
			case M: return e.displayName || "Context";
			case j: return (e._context.displayName || "Context") + ".Consumer";
			case N:
				var t = e.render;
				return e = e.displayName, e ||= (e = t.displayName || t.name || "") === "" ? "ForwardRef" : "ForwardRef(" + e + ")";
			case ne: return (t = e.displayName || null) === null ? ue(e.type) || "Memo" : t;
			case F:
				t = e._payload, e = e._init;
				try {
					return ue(e(t));
				} catch {}
		}
		return null;
	}
	var de = Array.isArray, L = n.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, R = r.__DOM_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE, fe = {
		pending: !1,
		data: null,
		method: null,
		action: null
	}, pe = [], me = -1;
	function he(e) {
		return { current: e };
	}
	function z(e) {
		0 > me || (e.current = pe[me], pe[me] = null, me--);
	}
	function B(e, t) {
		me++, pe[me] = e.current, e.current = t;
	}
	var ge = he(null), _e = he(null), ve = he(null), ye = he(null);
	function be(e, t) {
		switch (B(ve, t), B(_e, e), B(ge, null), t.nodeType) {
			case 9:
			case 11:
				e = (e = t.documentElement) && (e = e.namespaceURI) ? g6(e) : 0;
				break;
			default: if (e = t.tagName, t = t.namespaceURI) t = g6(t), e = _6(t, e);
			else switch (e) {
				case "svg":
					e = 1;
					break;
				case "math":
					e = 2;
					break;
				default: e = 0;
			}
		}
		z(ge), B(ge, e);
	}
	function xe() {
		z(ge), z(_e), z(ve);
	}
	function Se(e) {
		var t = e.memoizedState;
		t !== null && (Cx._currentValue = t.memoizedState, B(ye, e)), t = ge.current;
		var n = _6(t, e.type);
		t !== n && (B(_e, e), B(ge, n));
	}
	function Ce(e) {
		_e.current === e && (z(ge), z(_e)), ye.current === e && (z(ye), Cx._currentValue = fe);
	}
	var we, Te;
	function Ee(e) {
		if (we === void 0) try {
			throw Error();
		} catch (e) {
			var t = e.stack.trim().match(/\n( *(at )?)/);
			we = t && t[1] || "", Te = -1 < e.stack.indexOf("\n    at") ? " (<anonymous>)" : -1 < e.stack.indexOf("@") ? "@unknown:0:0" : "";
		}
		return "\n" + we + e + Te;
	}
	var et = !1;
	function V(e, t) {
		if (!e || et) return "";
		et = !0;
		var n = Error.prepareStackTrace;
		Error.prepareStackTrace = void 0;
		try {
			var r = { DetermineComponentFrameRoot: function() {
				try {
					if (t) {
						var n = function() {
							throw Error();
						};
						if (Object.defineProperty(n.prototype, "props", { set: function() {
							throw Error();
						} }), typeof Reflect == "object" && Reflect.construct) {
							try {
								Reflect.construct(n, []);
							} catch (e) {
								var r = e;
							}
							Reflect.construct(e, [], n);
						} else {
							try {
								n.call();
							} catch (e) {
								r = e;
							}
							n = !1;
							try {
								var i = Object.getOwnPropertyDescriptor(e.prototype, "props");
								Object.defineProperty(e.prototype, "props", {
									configurable: !0,
									set: function() {
										throw Error();
									}
								}), n = !0, new e();
							} finally {
								n && (i === void 0 ? delete e.prototype.props : Object.defineProperty(e.prototype, "props", i));
							}
						}
					} else {
						try {
							throw Error();
						} catch (e) {
							r = e;
						}
						(n = e()) && typeof n.catch == "function" && n.catch(function() {});
					}
				} catch (e) {
					if (e && r && typeof e.stack == "string") return [e.stack, r.stack];
				}
				return [null, null];
			} };
			r.DetermineComponentFrameRoot.displayName = "DetermineComponentFrameRoot";
			var i = Object.getOwnPropertyDescriptor(r.DetermineComponentFrameRoot, "name");
			i && i.configurable && Object.defineProperty(r.DetermineComponentFrameRoot, "name", { value: "DetermineComponentFrameRoot" });
			var a = r.DetermineComponentFrameRoot(), o = a[0], s = a[1];
			if (o && s) {
				var c = o.split("\n"), l = s.split("\n");
				for (i = r = 0; r < c.length && !c[r].includes("DetermineComponentFrameRoot");) r++;
				for (; i < l.length && !l[i].includes("DetermineComponentFrameRoot");) i++;
				if (r === c.length || i === l.length) for (r = c.length - 1, i = l.length - 1; 1 <= r && 0 <= i && c[r] !== l[i];) i--;
				for (; 1 <= r && 0 <= i; r--, i--) if (c[r] !== l[i]) {
					if (r !== 1 || i !== 1) do
						if (r--, i--, 0 > i || c[r] !== l[i]) {
							var u = "\n" + c[r].replace(" at new ", " at ");
							return e.displayName && u.includes("<anonymous>") && (u = u.replace("<anonymous>", e.displayName)), u;
						}
					while (1 <= r && 0 <= i);
					break;
				}
			}
		} finally {
			et = !1, Error.prepareStackTrace = n;
		}
		return (n = e ? e.displayName || e.name : "") ? Ee(n) : "";
	}
	function tt(e, t) {
		switch (e.tag) {
			case 26:
			case 27:
			case 5: return Ee(e.type);
			case 16: return Ee("Lazy");
			case 13: return e.child !== t && t !== null ? Ee("Suspense Fallback") : Ee("Suspense");
			case 19: return Ee("SuspenseList");
			case 0:
			case 15: return V(e.type, !1);
			case 11: return V(e.type.render, !1);
			case 1: return V(e.type, !0);
			case 31: return Ee("Activity");
			case 30: return Ee("ViewTransition");
			default: return "";
		}
	}
	function nt(e) {
		try {
			var t = "", n = null;
			do
				t += tt(e, n), n = e, e = e.return;
			while (e);
			return t;
		} catch (e) {
			return "\nError generating stack: " + e.message + "\n" + e.stack;
		}
	}
	var rt = Object.prototype.hasOwnProperty, it = t.unstable_scheduleCallback, at = t.unstable_cancelCallback, H = t.unstable_shouldYield, ot = t.unstable_requestPaint, st = t.unstable_now, ct = t.unstable_getCurrentPriorityLevel, lt = t.unstable_ImmediatePriority, ut = t.unstable_UserBlockingPriority, dt = t.unstable_NormalPriority, ft = t.unstable_LowPriority, pt = t.unstable_IdlePriority, mt = t.log, ht = t.unstable_setDisableYieldValue, gt = null, _t = null;
	function vt(e) {
		if (typeof mt == "function" && ht(e), _t && typeof _t.setStrictMode == "function") try {
			_t.setStrictMode(gt, e);
		} catch {}
	}
	var yt = Math.clz32 ? Math.clz32 : function(e) {
		return (e >>>= 0) == 0 ? 32 : 31 - (bt(e) / xt | 0) | 0;
	}, bt = Math.log, xt = Math.LN2, St = 256, Ct = 262144, wt = 4194304;
	function Tt(e) {
		var t = e & 42;
		if (t !== 0) return t;
		switch (e & -e) {
			case 1: return 1;
			case 2: return 2;
			case 4: return 4;
			case 8: return 8;
			case 16: return 16;
			case 32: return 32;
			case 64: return 64;
			case 128: return 128;
			case 256:
			case 512:
			case 1024:
			case 2048:
			case 4096:
			case 8192:
			case 16384:
			case 32768:
			case 65536:
			case 131072: return e & -e;
			case 262144:
			case 524288:
			case 1048576:
			case 2097152: return e & 3932160;
			case 4194304:
			case 8388608:
			case 16777216:
			case 33554432: return e & 62914560;
			case 67108864: return 67108864;
			case 0x8000000: return 0x8000000;
			case 268435456: return 268435456;
			case 536870912: return 536870912;
			case 0x40000000: return 0;
			default: return e;
		}
	}
	function Et(e, t, n) {
		var r = e.pendingLanes;
		if (r === 0) return 0;
		var i = 0, a = e.suspendedLanes, o = e.pingedLanes;
		e = e.warmLanes;
		var s = r & 0x7ffffff;
		return s === 0 ? (s = r & ~a) === 0 ? o === 0 ? n || (n = r & ~e) !== 0 && (i = Tt(n)) : i = Tt(o) : i = Tt(s) : (r = s & ~a) === 0 ? (o &= s) === 0 ? n || (n = s & ~e) !== 0 && (i = Tt(n)) : i = Tt(o) : i = Tt(r), i === 0 ? 0 : t !== 0 && t !== i && (t & a) === 0 && (a = i & -i, n = t & -t, a >= n || a === 32 && n & 4194048) ? t : i;
	}
	function en(e, t) {
		return (e.pendingLanes & ~(e.suspendedLanes & ~e.pingedLanes) & t) === 0;
	}
	function tn(e, t) {
		t & 8 && (t |= t & 32);
		var n = e.entangledLanes;
		if (n !== 0) for (e = e.entanglements, n &= t; 0 < n;) {
			var r = 31 - yt(n), i = 1 << r;
			t |= e[r], n &= ~i;
		}
		return t;
	}
	function nn(e, t) {
		switch (e) {
			case 1:
			case 2:
			case 4:
			case 8:
			case 64: return t + 250;
			case 16:
			case 32:
			case 128:
			case 256:
			case 512:
			case 1024:
			case 2048:
			case 4096:
			case 8192:
			case 16384:
			case 32768:
			case 65536:
			case 131072:
			case 262144:
			case 524288:
			case 1048576:
			case 2097152: return t + 5e3;
			default: return -1;
		}
	}
	function rn() {
		var e = wt;
		return !((wt <<= 1) & 62914560) && (wt = 4194304), e;
	}
	function an(e) {
		for (var t = [], n = 0; 31 > n; n++) t.push(e);
		return t;
	}
	function on(e, t) {
		e.pendingLanes |= t, t !== 268435456 && (e.suspendedLanes = 0, e.pingedLanes = 0, e.warmLanes = 0);
	}
	function sn(e, t, n) {
		e.pendingLanes |= t, e.suspendedLanes &= ~t;
		var r = 31 - yt(t);
		e.entangledLanes |= t, e.entanglements[r] = e.entanglements[r] | 0x40000000 | n & 261930;
	}
	function cn(e, t) {
		var n = e.entangledLanes |= t;
		for (e = e.entanglements; n;) {
			var r = 31 - yt(n), i = 1 << r;
			i & t | e[r] & t && (e[r] |= t), n &= ~i;
		}
	}
	function ln(e, t) {
		var n = t & -t;
		return ((n = n & 42 ? 1 : un(n)) & (e.suspendedLanes | t)) === 0 ? n : 0;
	}
	function un(e) {
		switch (e) {
			case 2:
				e = 1;
				break;
			case 8:
				e = 4;
				break;
			case 32:
				e = 16;
				break;
			case 256:
			case 512:
			case 1024:
			case 2048:
			case 4096:
			case 8192:
			case 16384:
			case 32768:
			case 65536:
			case 131072:
			case 262144:
			case 524288:
			case 1048576:
			case 2097152:
			case 4194304:
			case 8388608:
			case 16777216:
			case 33554432:
				e = 128;
				break;
			case 268435456:
				e = 0x8000000;
				break;
			default: e = 0;
		}
		return e;
	}
	function dn(e) {
		return e &= -e, 2 < e ? 8 < e ? e & 0x7ffffff ? 32 : 268435456 : 8 : 2;
	}
	function fn() {
		var e = R.p;
		return e === 0 ? (e = window.event) === void 0 ? 32 : u5(e.type) : e;
	}
	function pn(e, t) {
		var n = R.p;
		try {
			return R.p = e, t();
		} finally {
			R.p = n;
		}
	}
	var mn = Math.random().toString(36).slice(2), hn = "__reactFiber$" + mn, gn = "__reactProps$" + mn, _n = "__reactContainer$" + mn, vn = "__reactEvents$" + mn, yn = "__reactListeners$" + mn, bn = "__reactHandles$" + mn, xn = "__reactResources$" + mn, Sn = "__reactMarker$" + mn, Cn = "__reactLoad$" + mn;
	function wn(e) {
		delete e[hn], delete e[gn], delete e[yn], delete e[bn];
	}
	function Tn(e) {
		var t;
		if (t = e[hn]) return t;
		for (var n = e.parentNode; n;) {
			if (t = n[_n] || n[hn]) {
				if (n = t.alternate, t.child !== null || n !== null && n.child !== null) for (e = m8(e); e !== null;) {
					if (n = e[hn]) return n;
					e = m8(e);
				}
				return t;
			}
			e = n, n = e.parentNode;
		}
		return null;
	}
	function En(e) {
		if (e = e[hn] || e[_n]) {
			var t = e.tag;
			if (t === 5 || t === 6 || t === 13 || t === 31 || t === 26 || t === 27 || t === 3) return e;
		}
		return null;
	}
	function er(e) {
		var t = e.tag;
		if (t === 5 || t === 26 || t === 27 || t === 6) return e.stateNode;
		throw Error(i(33));
	}
	function tr(e) {
		var t = e[xn];
		return t ||= e[xn] = {
			hoistableStyles: /* @__PURE__ */ new Map(),
			hoistableScripts: /* @__PURE__ */ new Map()
		};
	}
	function nr(e) {
		e[Sn] = !0;
	}
	function rr(e) {
		e[Cn] = void 0;
	}
	var ir = /* @__PURE__ */ new Set(), ar = {};
	function U(e, t) {
		or(e, t), or(e + "Capture", t);
	}
	function or(e, t) {
		for (ar[e] = t, e = 0; e < t.length; e++) ir.add(t[e]);
	}
	var sr = RegExp("^[:A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD][:A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD\\-.0-9\\u00B7\\u0300-\\u036F\\u203F-\\u2040]*$"), cr = {}, lr = {}, W = !1;
	function ur() {
		var e = W;
		return W = !1, e;
	}
	function dr(e, t, n) {
		if (rt.call(lr, t) || !rt.call(cr, t) && (sr.test(t) ? lr[t] = !0 : (cr[t] = !0, 0))) {
			if (n === null) e.removeAttribute(t);
			else {
				switch (typeof n) {
					case "undefined":
					case "function":
					case "symbol":
						e.removeAttribute(t);
						return;
					case "boolean":
						var r = t.toLowerCase().slice(0, 5);
						if (r !== "data-" && r !== "aria-") {
							e.removeAttribute(t);
							return;
						}
				}
				e.setAttribute(t, n);
			}
		}
	}
	function fr(e, t, n) {
		if (n === null) e.removeAttribute(t);
		else {
			switch (typeof n) {
				case "undefined":
				case "function":
				case "symbol":
				case "boolean":
					e.removeAttribute(t);
					return;
			}
			e.setAttribute(t, n);
		}
	}
	function pr(e, t, n, r) {
		if (r === null) e.removeAttribute(n);
		else {
			switch (typeof r) {
				case "undefined":
				case "function":
				case "symbol":
				case "boolean":
					e.removeAttribute(n);
					return;
			}
			e.setAttributeNS(t, n, r);
		}
	}
	function mr(e) {
		switch (typeof e) {
			case "bigint":
			case "boolean":
			case "number":
			case "string":
			case "undefined":
			case "object": return e;
			default: return "";
		}
	}
	function hr(e) {
		var t = e.type;
		return (e = e.nodeName) && e.toLowerCase() === "input" && (t === "checkbox" || t === "radio");
	}
	function gr(e) {
		if (!e._valueTracker) {
			var t = hr(e) ? "checked" : "value";
			e._valueTracker = function(e, t, n) {
				var r = Object.getOwnPropertyDescriptor(e.constructor.prototype, t);
				if (!e.hasOwnProperty(t) && r !== void 0 && typeof r.get == "function" && typeof r.set == "function") {
					var i = r.get, a = r.set;
					return Object.defineProperty(e, t, {
						configurable: !0,
						get: function() {
							return i.call(this);
						},
						set: function(e) {
							n = "" + e, a.call(this, e);
						}
					}), Object.defineProperty(e, t, { enumerable: r.enumerable }), {
						getValue: function() {
							return n;
						},
						setValue: function(e) {
							n = "" + e;
						},
						stopTracking: function() {
							e._valueTracker = null, delete e[t];
						}
					};
				}
			}(e, t, "" + e[t]);
		}
	}
	function _r(e) {
		if (!e) return !1;
		var t = e._valueTracker;
		if (!t) return !0;
		var n = t.getValue(), r = "";
		return e && (r = hr(e) ? e.checked ? "true" : "false" : e.value), (e = r) !== n && (t.setValue(e), !0);
	}
	var vr = /[\n"\\]/g;
	function yr(e) {
		return e.replace(vr, function(e) {
			return "\\" + e.charCodeAt(0).toString(16) + " ";
		});
	}
	function br(e, t, n, r, i, a, o, s) {
		e.name = "", o != null && typeof o != "function" && typeof o != "symbol" && typeof o != "boolean" ? e.type = o : e.removeAttribute("type"), t == null ? o !== "submit" && o !== "reset" || e.removeAttribute("value") : o === "number" ? (t === 0 && e.value === "" || e.value != t) && (e.value = "" + mr(t)) : e.value !== "" + mr(t) && (e.value = "" + mr(t)), t == null ? n == null ? r != null && e.removeAttribute("value") : Sr(e, mr(n)) : o === "number" && e.value == t ? Sr(e, mr(e.value)) : Sr(e, mr(t)), i == null && a != null && (e.defaultChecked = !!a), i != null && (e.checked = i && typeof i != "function" && typeof i != "symbol"), s != null && typeof s != "function" && typeof s != "symbol" && typeof s != "boolean" ? e.name = "" + mr(s) : e.removeAttribute("name");
	}
	function xr(e, t, n, r, i, a, o, s) {
		if (a != null && typeof a != "function" && typeof a != "symbol" && typeof a != "boolean" && (e.type = a), t != null || n != null) {
			if (!(a !== "submit" && a !== "reset" || t != null)) {
				gr(e);
				return;
			}
			n = n == null ? "" : "" + mr(n), t = t == null ? n : "" + mr(t), s || t === e.value || (e.value = t), e.defaultValue = t;
		}
		r ??= i, r = typeof r != "function" && typeof r != "symbol" && !!r, e.checked = s ? e.checked : !!r, e.defaultChecked = !!r, o != null && typeof o != "function" && typeof o != "symbol" && typeof o != "boolean" && (e.name = o), gr(e);
	}
	function Sr(e, t) {
		e.defaultValue !== "" + t && (e.defaultValue = "" + t);
	}
	function Cr(e, t, n, r) {
		if (e = e.options, t) {
			t = {};
			for (var i = 0; i < n.length; i++) t["$" + n[i]] = !0;
			for (n = 0; n < e.length; n++) i = t.hasOwnProperty("$" + e[n].value), e[n].selected !== i && (e[n].selected = i), i && r && (e[n].defaultSelected = !0);
		} else {
			for (n = "" + mr(n), t = null, i = 0; i < e.length; i++) {
				if (e[i].value === n) {
					e[i].selected = !0, r && (e[i].defaultSelected = !0);
					return;
				}
				t !== null || e[i].disabled || (t = e[i]);
			}
			t !== null && (t.selected = !0);
		}
	}
	function wr(e, t, n) {
		t != null && ((t = "" + mr(t)) !== e.value && (e.value = t), n == null) ? e.defaultValue !== t && (e.defaultValue = t) : e.defaultValue = n == null ? "" : "" + mr(n);
	}
	function Tr(e, t, n, r) {
		if (t == null) {
			if (r != null) {
				if (n != null) throw Error(i(92));
				if (de(r)) {
					if (1 < r.length) throw Error(i(93));
					r = r[0];
				}
				n = r;
			}
			t = n ??= "";
		}
		n = mr(t), e.defaultValue = n, (r = e.textContent) === n && r !== "" && r !== null && (e.value = r), gr(e);
	}
	function Er(e, t) {
		if (t) {
			var n = e.firstChild;
			if (n && n === e.lastChild && n.nodeType === 3) {
				n.nodeValue = t;
				return;
			}
		}
		e.textContent = t;
	}
	var ei = new Set("animationIterationCount aspectRatio borderImageOutset borderImageSlice borderImageWidth boxFlex boxFlexGroup boxOrdinalGroup columnCount columns flex flexGrow flexPositive flexShrink flexNegative flexOrder gridArea gridRow gridRowEnd gridRowSpan gridRowStart gridColumn gridColumnEnd gridColumnSpan gridColumnStart fontWeight lineClamp lineHeight opacity order orphans scale tabSize widows zIndex zoom fillOpacity floodOpacity stopOpacity strokeDasharray strokeDashoffset strokeMiterlimit strokeOpacity strokeWidth MozAnimationIterationCount MozBoxFlex MozBoxFlexGroup MozLineClamp msAnimationIterationCount msFlex msZoom msFlexGrow msFlexNegative msFlexOrder msFlexPositive msFlexShrink msGridColumn msGridColumnSpan msGridRow msGridRowSpan WebkitAnimationIterationCount WebkitBoxFlex WebKitBoxFlexGroup WebkitBoxOrdinalGroup WebkitColumnCount WebkitColumns WebkitFlex WebkitFlexGrow WebkitFlexPositive WebkitFlexShrink WebkitLineClamp".split(" "));
	function ti(e, t, n) {
		var r = t.indexOf("--") === 0;
		n == null || typeof n == "boolean" || n === "" ? r ? e.setProperty(t, "") : t === "float" ? e.cssFloat = "" : e[t] = "" : r ? e.setProperty(t, n) : typeof n != "number" || n === 0 || ei.has(t) ? t === "float" ? e.cssFloat = n : e[t] = ("" + n).trim() : e[t] = n + "px";
	}
	function ni(e, t, n) {
		if (t != null && typeof t != "object") throw Error(i(62));
		if (e = e.style, n != null) {
			for (var r in n) !n.hasOwnProperty(r) || t != null && t.hasOwnProperty(r) || (r.indexOf("--") === 0 ? e.setProperty(r, "") : r === "float" ? e.cssFloat = "" : e[r] = "", W = !0);
			for (var a in t) r = t[a], t.hasOwnProperty(a) && n[a] !== r && (ti(e, a, r), W = !0);
		} else for (var o in t) t.hasOwnProperty(o) && ti(e, o, t[o]);
	}
	function ri(e) {
		if (e.indexOf("-") === -1) return !1;
		switch (e) {
			case "annotation-xml":
			case "color-profile":
			case "font-face":
			case "font-face-src":
			case "font-face-uri":
			case "font-face-format":
			case "font-face-name":
			case "missing-glyph": return !1;
			default: return !0;
		}
	}
	var ii = /* @__PURE__ */ new Map([
		["acceptCharset", "accept-charset"],
		["htmlFor", "for"],
		["httpEquiv", "http-equiv"],
		["crossOrigin", "crossorigin"],
		["accentHeight", "accent-height"],
		["alignmentBaseline", "alignment-baseline"],
		["arabicForm", "arabic-form"],
		["baselineShift", "baseline-shift"],
		["capHeight", "cap-height"],
		["clipPath", "clip-path"],
		["clipRule", "clip-rule"],
		["colorInterpolation", "color-interpolation"],
		["colorInterpolationFilters", "color-interpolation-filters"],
		["colorProfile", "color-profile"],
		["colorRendering", "color-rendering"],
		["dominantBaseline", "dominant-baseline"],
		["enableBackground", "enable-background"],
		["fillOpacity", "fill-opacity"],
		["fillRule", "fill-rule"],
		["floodColor", "flood-color"],
		["floodOpacity", "flood-opacity"],
		["fontFamily", "font-family"],
		["fontSize", "font-size"],
		["fontSizeAdjust", "font-size-adjust"],
		["fontStretch", "font-stretch"],
		["fontStyle", "font-style"],
		["fontVariant", "font-variant"],
		["fontWeight", "font-weight"],
		["glyphName", "glyph-name"],
		["glyphOrientationHorizontal", "glyph-orientation-horizontal"],
		["glyphOrientationVertical", "glyph-orientation-vertical"],
		["horizAdvX", "horiz-adv-x"],
		["horizOriginX", "horiz-origin-x"],
		["imageRendering", "image-rendering"],
		["letterSpacing", "letter-spacing"],
		["lightingColor", "lighting-color"],
		["markerEnd", "marker-end"],
		["markerMid", "marker-mid"],
		["markerStart", "marker-start"],
		["maskType", "mask-type"],
		["overlinePosition", "overline-position"],
		["overlineThickness", "overline-thickness"],
		["paintOrder", "paint-order"],
		["panose-1", "panose-1"],
		["pointerEvents", "pointer-events"],
		["renderingIntent", "rendering-intent"],
		["shapeRendering", "shape-rendering"],
		["stopColor", "stop-color"],
		["stopOpacity", "stop-opacity"],
		["strikethroughPosition", "strikethrough-position"],
		["strikethroughThickness", "strikethrough-thickness"],
		["strokeDasharray", "stroke-dasharray"],
		["strokeDashoffset", "stroke-dashoffset"],
		["strokeLinecap", "stroke-linecap"],
		["strokeLinejoin", "stroke-linejoin"],
		["strokeMiterlimit", "stroke-miterlimit"],
		["strokeOpacity", "stroke-opacity"],
		["strokeWidth", "stroke-width"],
		["textAnchor", "text-anchor"],
		["textDecoration", "text-decoration"],
		["textRendering", "text-rendering"],
		["transformOrigin", "transform-origin"],
		["underlinePosition", "underline-position"],
		["underlineThickness", "underline-thickness"],
		["unicodeBidi", "unicode-bidi"],
		["unicodeRange", "unicode-range"],
		["unitsPerEm", "units-per-em"],
		["vAlphabetic", "v-alphabetic"],
		["vHanging", "v-hanging"],
		["vIdeographic", "v-ideographic"],
		["vMathematical", "v-mathematical"],
		["vectorEffect", "vector-effect"],
		["vertAdvY", "vert-adv-y"],
		["vertOriginX", "vert-origin-x"],
		["vertOriginY", "vert-origin-y"],
		["wordSpacing", "word-spacing"],
		["writingMode", "writing-mode"],
		["xmlnsXlink", "xmlns:xlink"],
		["xHeight", "x-height"]
	]), ai = /^[\u0000-\u001F ]*j[\r\n\t]*a[\r\n\t]*v[\r\n\t]*a[\r\n\t]*s[\r\n\t]*c[\r\n\t]*r[\r\n\t]*i[\r\n\t]*p[\r\n\t]*t[\r\n\t]*:/i;
	function oi(e) {
		return ai.test("" + e) ? "javascript:throw new Error('React has blocked a javascript: URL as a security precaution.')" : e;
	}
	function si() {}
	var ci = null;
	function li(e) {
		return (e = e.target || e.srcElement || window).correspondingUseElement && (e = e.correspondingUseElement), e.nodeType === 3 ? e.parentNode : e;
	}
	var ui = null, di = null;
	function fi(e) {
		var t = En(e);
		if (t && (e = t.stateNode)) {
			var n = e[gn] || null;
			switch (e = t.stateNode, t.type) {
				case "input":
					if (br(e, n.value, n.defaultValue, n.defaultValue, n.checked, n.defaultChecked, n.type, n.name), t = n.name, n.type === "radio" && t != null) {
						for (n = e; n.parentNode;) n = n.parentNode;
						for (n = n.querySelectorAll("input[name=\"" + yr("" + t) + "\"][type=\"radio\"]"), t = 0; t < n.length; t++) {
							var r = n[t];
							if (r !== e && r.form === e.form) {
								var a = r[gn] || null;
								if (!a) throw Error(i(90));
								br(r, a.value, a.defaultValue, a.defaultValue, a.checked, a.defaultChecked, a.type, a.name);
							}
						}
						for (t = 0; t < n.length; t++) (r = n[t]).form === e.form && _r(r);
					}
					break;
				case "textarea":
					wr(e, n.value, n.defaultValue);
					break;
				case "select": (t = n.value) != null && Cr(e, !!n.multiple, t, !1);
			}
		}
	}
	var pi = !1;
	function mi(e, t, n) {
		if (pi) return e(t, n);
		pi = !0;
		try {
			return e(t);
		} finally {
			if (pi = !1, (ui !== null || di !== null) && (C2(), ui && (t = ui, e = di, di = ui = null, fi(t), e))) for (t = 0; t < e.length; t++) fi(e[t]);
		}
	}
	function hi(e, t) {
		var n = e.stateNode;
		if (n === null) return null;
		var r = n[gn] || null;
		if (r === null) return null;
		switch (n = r[t], t) {
			case "onClick":
			case "onClickCapture":
			case "onDoubleClick":
			case "onDoubleClickCapture":
			case "onMouseDown":
			case "onMouseDownCapture":
			case "onMouseMove":
			case "onMouseMoveCapture":
			case "onMouseUp":
			case "onMouseUpCapture":
			case "onMouseEnter":
				(r = !r.disabled) || (e = e.type, r = e !== "button" && e !== "input" && e !== "select" && e !== "textarea"), e = !r;
				break;
			default: e = !1;
		}
		if (e) return null;
		if (n && typeof n != "function") throw Error(i(231, t, typeof n));
		return n;
	}
	var gi = typeof window < "u" && window.document !== void 0 && window.document.createElement !== void 0, _i = !1;
	if (gi) try {
		var vi = {};
		Object.defineProperty(vi, "passive", { get: function() {
			_i = !0;
		} }), window.addEventListener("test", vi, vi), window.removeEventListener("test", vi, vi);
	} catch {
		_i = !1;
	}
	var yi = null, bi = null, xi = null;
	function Si() {
		if (xi) return xi;
		var e, t = bi, n = t.length, r, i = "value" in yi ? yi.value : yi.textContent, a = i.length;
		for (e = 0; e < n && t[e] === i[e]; e++);
		var o = n - e;
		for (r = 1; r <= o && t[n - r] === i[a - r]; r++);
		return xi = i.slice(e, 1 < r ? 1 - r : void 0);
	}
	function Ci(e) {
		var t = e.keyCode;
		return "charCode" in e ? (e = e.charCode) === 0 && t === 13 && (e = 13) : e = t, e === 10 && (e = 13), 32 <= e || e === 13 ? e : 0;
	}
	function wi() {
		return !0;
	}
	function Ti() {
		return !1;
	}
	function Ei(e) {
		function t(t, n, r, i, a) {
			for (var o in this._reactName = t, this._targetInst = r, this.type = n, this.nativeEvent = i, this.target = a, this.currentTarget = null, e) e.hasOwnProperty(o) && (t = e[o], this[o] = t ? t(i) : i[o]);
			return this.isDefaultPrevented = (i.defaultPrevented == null ? !1 === i.returnValue : i.defaultPrevented) ? wi : Ti, this.isPropagationStopped = Ti, this;
		}
		return T(t.prototype, {
			preventDefault: function() {
				this.defaultPrevented = !0;
				var e = this.nativeEvent;
				e && (e.preventDefault ? e.preventDefault() : typeof e.returnValue != "unknown" && (e.returnValue = !1), this.isDefaultPrevented = wi);
			},
			stopPropagation: function() {
				var e = this.nativeEvent;
				e && (e.stopPropagation ? e.stopPropagation() : typeof e.cancelBubble != "unknown" && (e.cancelBubble = !0), this.isPropagationStopped = wi);
			},
			persist: function() {},
			isPersistent: wi
		}), t;
	}
	var ea = {
		eventPhase: 0,
		bubbles: 0,
		cancelable: 0,
		timeStamp: function(e) {
			return e.timeStamp || Date.now();
		},
		defaultPrevented: 0,
		isTrusted: 0
	}, ta = Ei(ea), na = T({}, ea, {
		view: 0,
		detail: 0
	}), ra = Ei(na), ia, aa, oa, sa = T({}, na, {
		screenX: 0,
		screenY: 0,
		clientX: 0,
		clientY: 0,
		pageX: 0,
		pageY: 0,
		ctrlKey: 0,
		shiftKey: 0,
		altKey: 0,
		metaKey: 0,
		getModifierState: va,
		button: 0,
		buttons: 0,
		relatedTarget: function(e) {
			return e.relatedTarget === void 0 ? e.fromElement === e.srcElement ? e.toElement : e.fromElement : e.relatedTarget;
		},
		movementX: function(e) {
			return "movementX" in e ? e.movementX : (e !== oa && (oa && e.type === "mousemove" ? (ia = e.screenX - oa.screenX, aa = e.screenY - oa.screenY) : aa = ia = 0, oa = e), ia);
		},
		movementY: function(e) {
			return "movementY" in e ? e.movementY : aa;
		}
	}), ca = Ei(sa), la = Ei(T({}, sa, { dataTransfer: 0 })), ua = Ei(T({}, na, { relatedTarget: 0 })), da = Ei(T({}, ea, {
		animationName: 0,
		elapsedTime: 0,
		pseudoElement: 0
	})), fa = Ei(T({}, ea, { clipboardData: function(e) {
		return "clipboardData" in e ? e.clipboardData : window.clipboardData;
	} })), pa = Ei(T({}, ea, { data: 0 })), ma = {
		Esc: "Escape",
		Spacebar: " ",
		Left: "ArrowLeft",
		Up: "ArrowUp",
		Right: "ArrowRight",
		Down: "ArrowDown",
		Del: "Delete",
		Win: "OS",
		Menu: "ContextMenu",
		Apps: "ContextMenu",
		Scroll: "ScrollLock",
		MozPrintableKey: "Unidentified"
	}, ha = {
		8: "Backspace",
		9: "Tab",
		12: "Clear",
		13: "Enter",
		16: "Shift",
		17: "Control",
		18: "Alt",
		19: "Pause",
		20: "CapsLock",
		27: "Escape",
		32: " ",
		33: "PageUp",
		34: "PageDown",
		35: "End",
		36: "Home",
		37: "ArrowLeft",
		38: "ArrowUp",
		39: "ArrowRight",
		40: "ArrowDown",
		45: "Insert",
		46: "Delete",
		112: "F1",
		113: "F2",
		114: "F3",
		115: "F4",
		116: "F5",
		117: "F6",
		118: "F7",
		119: "F8",
		120: "F9",
		121: "F10",
		122: "F11",
		123: "F12",
		144: "NumLock",
		145: "ScrollLock",
		224: "Meta"
	}, ga = {
		Alt: "altKey",
		Control: "ctrlKey",
		Meta: "metaKey",
		Shift: "shiftKey"
	};
	function _a(e) {
		var t = this.nativeEvent;
		return t.getModifierState ? t.getModifierState(e) : (e = ga[e]) ? !!t[e] : !1;
	}
	function va() {
		return _a;
	}
	var ya = Ei(T({}, na, {
		key: function(e) {
			if (e.key) {
				var t = ma[e.key] || e.key;
				if (t !== "Unidentified") return t;
			}
			return e.type === "keypress" ? (e = Ci(e)) === 13 ? "Enter" : String.fromCharCode(e) : e.type === "keydown" || e.type === "keyup" ? ha[e.keyCode] || "Unidentified" : "";
		},
		code: 0,
		location: 0,
		ctrlKey: 0,
		shiftKey: 0,
		altKey: 0,
		metaKey: 0,
		repeat: 0,
		locale: 0,
		getModifierState: va,
		charCode: function(e) {
			return e.type === "keypress" ? Ci(e) : 0;
		},
		keyCode: function(e) {
			return e.type === "keydown" || e.type === "keyup" ? e.keyCode : 0;
		},
		which: function(e) {
			return e.type === "keypress" ? Ci(e) : e.type === "keydown" || e.type === "keyup" ? e.keyCode : 0;
		}
	})), ba = Ei(T({}, sa, {
		pointerId: 0,
		width: 0,
		height: 0,
		pressure: 0,
		tangentialPressure: 0,
		tiltX: 0,
		tiltY: 0,
		twist: 0,
		pointerType: 0,
		isPrimary: 0
	})), xa = Ei(T({}, ea, { submitter: 0 })), Sa = Ei(T({}, na, {
		touches: 0,
		targetTouches: 0,
		changedTouches: 0,
		altKey: 0,
		metaKey: 0,
		ctrlKey: 0,
		shiftKey: 0,
		getModifierState: va
	})), Ca = Ei(T({}, ea, {
		propertyName: 0,
		elapsedTime: 0,
		pseudoElement: 0
	})), wa = Ei(T({}, sa, {
		deltaX: function(e) {
			return "deltaX" in e ? e.deltaX : "wheelDeltaX" in e ? -e.wheelDeltaX : 0;
		},
		deltaY: function(e) {
			return "deltaY" in e ? e.deltaY : "wheelDeltaY" in e ? -e.wheelDeltaY : "wheelDelta" in e ? -e.wheelDelta : 0;
		},
		deltaZ: 0,
		deltaMode: 0
	})), Ta = Ei(T({}, ea, {
		newState: 0,
		oldState: 0,
		source: 0
	})), Ea = [
		9,
		13,
		27,
		32
	], eo = gi && "CompositionEvent" in window, to = null;
	gi && "documentMode" in document && (to = document.documentMode);
	var no = gi && "TextEvent" in window && !to, ro = gi && (!eo || to && 8 < to && 11 >= to), io = " ", ao = !1;
	function oo(e, t) {
		switch (e) {
			case "keyup": return Ea.indexOf(t.keyCode) !== -1;
			case "keydown": return t.keyCode !== 229;
			case "keypress":
			case "mousedown":
			case "focusout": return !0;
			default: return !1;
		}
	}
	function so(e) {
		return typeof (e = e.detail) == "object" && "data" in e ? e.data : null;
	}
	var co = !1, lo = {
		color: !0,
		date: !0,
		datetime: !0,
		"datetime-local": !0,
		email: !0,
		month: !0,
		number: !0,
		password: !0,
		range: !0,
		search: !0,
		tel: !0,
		text: !0,
		time: !0,
		url: !0,
		week: !0
	};
	function uo(e) {
		var t = e && e.nodeName && e.nodeName.toLowerCase();
		return t === "input" ? !!lo[e.type] : t === "textarea";
	}
	function fo(e, t, n, r) {
		ui ? di ? di.push(r) : di = [r] : ui = r, t = e6(t, "onChange"), 0 < t.length && (n = new ta("onChange", "change", null, n, r), e.push({
			event: n,
			listeners: t
		}));
	}
	var po = null, mo = null;
	function ho(e) {
		b3(e, 0);
	}
	function go(e) {
		if (_r(er(e))) return e;
	}
	function _o(e, t) {
		if (e === "change") return t;
	}
	var vo = !1;
	if (gi) {
		var yo;
		if (gi) {
			var bo = "oninput" in document;
			if (!bo) {
				var xo = document.createElement("div");
				xo.setAttribute("oninput", "return;"), bo = typeof xo.oninput == "function";
			}
			yo = bo;
		} else yo = !1;
		vo = yo && (!document.documentMode || 9 < document.documentMode);
	}
	function So() {
		po && (po.detachEvent("onpropertychange", Co), mo = po = null);
	}
	function Co(e) {
		if (e.propertyName === "value" && go(mo)) {
			var t = [];
			fo(t, mo, e, li(e)), mi(ho, t);
		}
	}
	function wo(e, t, n) {
		e === "focusin" ? (So(), po = t, mo = n, po.attachEvent("onpropertychange", Co)) : e === "focusout" && So();
	}
	function To(e) {
		if (e === "selectionchange" || e === "keyup" || e === "keydown") return go(mo);
	}
	function Eo(e, t) {
		if (e === "click") return go(t);
	}
	function es(e, t) {
		if (e === "input" || e === "change") return go(t);
	}
	var ts = typeof Object.is == "function" ? Object.is : function(e, t) {
		return e === t && (e !== 0 || 1 / e == 1 / t) || e !== e && t !== t;
	};
	function ns(e, t) {
		if (ts(e, t)) return !0;
		if (typeof e != "object" || !e || typeof t != "object" || !t) return !1;
		var n = Object.keys(e), r = Object.keys(t);
		if (n.length !== r.length) return !1;
		for (r = 0; r < n.length; r++) {
			var i = n[r];
			if (!rt.call(t, i) || !ts(e[i], t[i])) return !1;
		}
		return !0;
	}
	function rs(e) {
		if ((e ||= typeof document < "u" ? document : void 0) === void 0) return null;
		try {
			return e.activeElement || e.body;
		} catch {
			return e.body;
		}
	}
	function is(e) {
		for (; e && e.firstChild;) e = e.firstChild;
		return e;
	}
	function as(e, t) {
		var n = is(e);
		e = 0;
		for (var r; n;) {
			if (n.nodeType === 3) {
				if (r = e + n.textContent.length, e <= t && r >= t) return {
					node: n,
					offset: t - e
				};
				e = r;
			}
			e: {
				for (; n;) {
					if (n.nextSibling) {
						n = n.nextSibling;
						break e;
					}
					n = n.parentNode;
				}
				n = void 0;
			}
			n = is(n);
		}
	}
	function os(e, t) {
		return e && t ? e === t ? !0 : e && e.nodeType === 3 ? !1 : t && t.nodeType === 3 ? os(e, t.parentNode) : "contains" in e ? e.contains(t) : e.compareDocumentPosition ? !!(e.compareDocumentPosition(t) & 16) : !1 : !1;
	}
	function ss(e) {
		e = e != null && e.ownerDocument != null && e.ownerDocument.defaultView != null ? e.ownerDocument.defaultView : window;
		for (var t = rs(e.document); t instanceof e.HTMLIFrameElement;) {
			try {
				var n = typeof t.contentWindow.location.href == "string";
			} catch {
				n = !1;
			}
			if (n) e = t.contentWindow;
			else break;
			t = rs(e.document);
		}
		return t;
	}
	function cs(e) {
		var t = e && e.nodeName && e.nodeName.toLowerCase();
		return t && (t === "input" && (e.type === "text" || e.type === "search" || e.type === "tel" || e.type === "url" || e.type === "password") || t === "textarea" || e.contentEditable === "true");
	}
	var ls = gi && "documentMode" in document && 11 >= document.documentMode, us = null, ds = null, fs = null, ps = !1;
	function ms(e, t, n) {
		var r = n.window === n ? n.document : n.nodeType === 9 ? n : n.ownerDocument;
		ps || us == null || us !== rs(r) || (r = us, "selectionStart" in r && cs(r) ? r = {
			start: r.selectionStart,
			end: r.selectionEnd
		} : (r = (r.ownerDocument && r.ownerDocument.defaultView || window).getSelection(), r = {
			anchorNode: r.anchorNode,
			anchorOffset: r.anchorOffset,
			focusNode: r.focusNode,
			focusOffset: r.focusOffset
		}), fs && ns(fs, r) || (fs = r, r = e6(ds, "onSelect"), 0 < r.length && (t = new ta("onSelect", "select", null, t, n), e.push({
			event: t,
			listeners: r
		}), t.target = us)));
	}
	function hs(e, t) {
		var n = {};
		return n[e.toLowerCase()] = t.toLowerCase(), n["Webkit" + e] = "webkit" + t, n["Moz" + e] = "moz" + t, n;
	}
	var gs = {
		animationend: hs("Animation", "AnimationEnd"),
		animationiteration: hs("Animation", "AnimationIteration"),
		animationstart: hs("Animation", "AnimationStart"),
		transitionrun: hs("Transition", "TransitionRun"),
		transitionstart: hs("Transition", "TransitionStart"),
		transitioncancel: hs("Transition", "TransitionCancel"),
		transitionend: hs("Transition", "TransitionEnd")
	}, _s = {}, vs = {};
	gi && (vs = document.createElement("div").style, "AnimationEvent" in window || (delete gs.animationend.animation, delete gs.animationiteration.animation, delete gs.animationstart.animation), "TransitionEvent" in window || delete gs.transitionend.transition);
	function ys(e) {
		if (_s[e]) return _s[e];
		if (!gs[e]) return e;
		var t = gs[e], n;
		for (n in t) if (t.hasOwnProperty(n) && n in vs) return _s[e] = t[n];
		return e;
	}
	var bs = ys("animationend"), xs = ys("animationiteration"), Ss = ys("animationstart"), Cs = ys("transitionrun"), ws = ys("transitionstart"), Ts = ys("transitioncancel"), Es = ys("transitionend"), ec = /* @__PURE__ */ new Map(), tc = "abort auxClick beforeToggle cancel canPlay canPlayThrough click close contextMenu copy cut drag dragEnd dragEnter dragExit dragLeave dragOver dragStart drop durationChange emptied encrypted ended error fullscreenChange fullscreenError gotPointerCapture input invalid keyDown keyPress keyUp load loadedData loadedMetadata loadStart lostPointerCapture mouseDown mouseMove mouseOut mouseOver mouseUp paste pause play playing pointerCancel pointerDown pointerMove pointerOut pointerOver pointerUp progress rateChange reset resize seeked seeking stalled submit suspend timeUpdate touchCancel touchEnd touchStart volumeChange scroll toggle touchMove waiting wheel".split(" ");
	tc.push("scrollEnd");
	function nc(e, t) {
		ec.set(e, t), U(t, [e]);
	}
	var rc = 0;
	function ic(e, t) {
		if (e.name != null && e.name !== "auto") return e.name;
		if (t.autoName !== null) return t.autoName;
		e = i2.identifierPrefix;
		var n = rc++;
		return e = "_" + e + "t_" + n.toString(32) + "_", t.autoName = e;
	}
	function ac(e) {
		if (e == null || typeof e == "string") return e;
		var t = null, n = f2;
		if (n !== null) for (var r = 0; r < n.length; r++) {
			var i = e[n[r]];
			if (i != null) {
				if (i === "none") return "none";
				t = t == null ? i : t + (" " + i);
			}
		}
		return t ?? e.default;
	}
	function oc(e, t) {
		return e = ac(e), (t = ac(t)) == null ? e === "auto" ? null : e : t === "auto" ? null : t;
	}
	var sc = typeof reportError == "function" ? reportError : function(e) {
		if (typeof window == "object" && typeof window.ErrorEvent == "function") {
			var t = new window.ErrorEvent("error", {
				bubbles: !0,
				cancelable: !0,
				message: typeof e == "object" && e && typeof e.message == "string" ? String(e.message) : String(e),
				error: e
			});
			if (!window.dispatchEvent(t)) return;
		} else if (typeof process == "object" && typeof process.emit == "function") {
			process.emit("uncaughtException", e);
			return;
		}
		console.error(e);
	}, cc = [], lc = 0, uc = 0;
	function dc() {
		for (var e = lc, t = uc = lc = 0; t < e;) {
			var n = cc[t];
			cc[t++] = null;
			var r = cc[t];
			cc[t++] = null;
			var i = cc[t];
			cc[t++] = null;
			var a = cc[t];
			if (cc[t++] = null, r !== null && i !== null) {
				var o = r.pending;
				o === null ? i.next = i : (i.next = o.next, o.next = i), r.pending = i;
			}
			a !== 0 && hc(n, i, a);
		}
	}
	function fc(e, t, n, r) {
		cc[lc++] = e, cc[lc++] = t, cc[lc++] = n, cc[lc++] = r, uc |= r, e.lanes |= r, (e = e.alternate) !== null && (e.lanes |= r);
	}
	function pc(e, t, n, r) {
		return fc(e, t, n, r), gc(e);
	}
	function mc(e, t) {
		return fc(e, null, null, t), gc(e);
	}
	function hc(e, t, n) {
		e.lanes |= n;
		var r = e.alternate;
		r !== null && (r.lanes |= n);
		for (var i = !1, a = e.return; a !== null;) a.childLanes |= n, (r = a.alternate) !== null && (r.childLanes |= n), a.tag === 22 && ((e = a.stateNode) === null || e._visibility & 1 || (i = !0)), e = a, a = a.return;
		return e.tag === 3 ? (a = e.stateNode, i && t !== null && (i = 31 - yt(n), e = a.hiddenUpdates, (r = e[i]) === null ? e[i] = [t] : r.push(t), t.lane = n | 536870912), a) : null;
	}
	function gc(e) {
		if (50 < p2) throw p2 = 0, m2 = null, Error(i(185));
		for (var t = e.return; t !== null;) e = t, t = e.return;
		return e.tag === 3 ? e.stateNode : null;
	}
	var _c = {};
	function vc(e, t, n, r) {
		this.tag = e, this.key = n, this.sibling = this.child = this.return = this.stateNode = this.type = this.elementType = null, this.index = 0, this.refCleanup = this.ref = null, this.pendingProps = t, this.dependencies = this.memoizedState = this.updateQueue = this.memoizedProps = null, this.mode = r, this.subtreeFlags = this.flags = 0, this.deletions = null, this.childLanes = this.lanes = 0, this.alternate = null;
	}
	function yc(e, t, n, r) {
		return new vc(e, t, n, r);
	}
	function bc(e) {
		return !(!(e = e.prototype) || !e.isReactComponent);
	}
	function xc(e, t) {
		var n = e.alternate;
		return n === null ? (n = yc(e.tag, t, e.key, e.mode), n.elementType = e.elementType, n.type = e.type, n.stateNode = e.stateNode, n.alternate = e, e.alternate = n) : (n.pendingProps = t, n.type = e.type, n.flags = 0, n.subtreeFlags = 0, n.deletions = null), n.flags = e.flags & 0x47f00000, n.childLanes = e.childLanes, n.lanes = e.lanes, n.child = e.child, n.memoizedProps = e.memoizedProps, n.memoizedState = e.memoizedState, n.updateQueue = e.updateQueue, t = e.dependencies, n.dependencies = t === null ? null : {
			lanes: t.lanes,
			firstContext: t.firstContext
		}, n.sibling = e.sibling, n.index = e.index, n.ref = e.ref, n.refCleanup = e.refCleanup, n;
	}
	function Sc(e, t) {
		e.flags &= 0x47f00002;
		var n = e.alternate;
		return n === null ? (e.childLanes = 0, e.lanes = t, e.child = null, e.subtreeFlags = 0, e.memoizedProps = null, e.memoizedState = null, e.updateQueue = null, e.dependencies = null, e.stateNode = null) : (e.childLanes = n.childLanes, e.lanes = n.lanes, e.child = n.child, e.subtreeFlags = 0, e.deletions = null, e.memoizedProps = n.memoizedProps, e.memoizedState = n.memoizedState, e.updateQueue = n.updateQueue, e.type = n.type, t = n.dependencies, e.dependencies = t === null ? null : {
			lanes: t.lanes,
			firstContext: t.firstContext
		}), e;
	}
	function Cc(e, t, n, r, a, o) {
		var s = 0;
		if (typeof (r = e) == "function") bc(r) && (s = 1);
		else if (typeof r == "string") s = function(e, t, n) {
			if (n === 1 || t.itemProp != null) return !1;
			switch (e) {
				case "meta":
				case "title": return !0;
				case "style":
					if (typeof t.precedence != "string" || typeof t.href != "string" || t.href === "") break;
					return !0;
				case "link":
					if (typeof t.rel != "string" || typeof t.href != "string" || t.href === "" || t.onLoad || t.onError) break;
					return t.rel !== "stylesheet" || (e = t.disabled, typeof t.precedence == "string" && e == null);
				case "script": if (t.async && typeof t.async != "function" && typeof t.async != "symbol" && !t.onLoad && !t.onError && t.src && typeof t.src == "string") return !0;
			}
			return !1;
		}(e, n, ge.current) ? 26 : e === "html" || e === "head" || e === "body" ? 27 : 5;
		else e: switch (r) {
			case I: return e = yc(31, n, t, a), e.elementType = I, e.lanes = o, e;
			case k: return wc(n.children, a, o, t);
			case A:
				s = 8, a |= 24;
				break;
			case ee: return e = yc(12, n, t, a | 2), e.elementType = ee, e.lanes = o, e;
			case te: return e = yc(13, n, t, a), e.elementType = te, e.lanes = o, e;
			case P: return e = yc(19, n, t, a), e.elementType = P, e.lanes = o, e;
			case re:
			case ae: return e = a | 32, e = yc(30, n, t, e), e.elementType = ae, e.lanes = o, e.stateNode = {
				autoName: null,
				paired: null,
				clones: null,
				ref: null
			}, e;
			default:
				if (typeof r == "object" && r) switch (r.$$typeof) {
					case M:
						s = 10;
						break e;
					case j:
						s = 9;
						break e;
					case N:
						s = 11;
						break e;
					case ne:
						s = 14;
						break e;
					case F:
						s = 16, r = null;
						break e;
				}
				s = 29, n = Error(i(130, e === null ? "null" : typeof e, "")), r = null;
		}
		return t = yc(s, n, t, a), t.elementType = e, t.type = r, t.lanes = o, t;
	}
	function wc(e, t, n, r) {
		return e = yc(7, e, r, t), e.lanes = n, e;
	}
	function Tc(e, t, n) {
		return e = yc(6, e, null, t), e.lanes = n, e;
	}
	function Ec(e) {
		var t = yc(18, null, null, 0);
		return t.stateNode = e, t;
	}
	function el(e, t, n) {
		return t = yc(4, e.children === null ? [] : e.children, e.key, t), t.lanes = n, t.stateNode = {
			containerInfo: e.containerInfo,
			pendingChildren: null,
			implementation: e.implementation
		}, t;
	}
	var G = /* @__PURE__ */ new WeakMap();
	function tl(e, t) {
		if (typeof e == "object" && e) {
			var n = G.get(e);
			return n === void 0 ? (t = {
				value: e,
				source: t,
				stack: nt(t)
			}, G.set(e, t), t) : n;
		}
		return {
			value: e,
			source: t,
			stack: nt(t)
		};
	}
	var nl = [], rl = 0, il = null, al = 0, ol = [], sl = 0, cl = null, ll = 1, ul = "";
	function dl(e, t) {
		nl[rl++] = al, nl[rl++] = il, il = e, al = t;
	}
	function fl(e, t, n) {
		ol[sl++] = ll, ol[sl++] = ul, ol[sl++] = cl, cl = e;
		var r = ll;
		e = ul;
		var i = 32 - yt(r) - 1;
		r &= ~(1 << i), n += 1;
		var a = 32 - yt(t) + i;
		if (30 < a) {
			var o = i - i % 5;
			a = (r & (1 << o) - 1).toString(32), r >>= o, i -= o, ll = 1 << 32 - yt(t) + i | n << i | r, ul = a + e;
		} else ll = 1 << a | n << i | r, ul = e;
	}
	function pl(e) {
		e.return !== null && (dl(e, 1), fl(e, 1, 0));
	}
	function ml(e) {
		for (; e === il;) il = nl[--rl], nl[rl] = null, al = nl[--rl], nl[rl] = null;
		for (; e === cl;) cl = ol[--sl], ol[sl] = null, ul = ol[--sl], ol[sl] = null, ll = ol[--sl], ol[sl] = null;
	}
	function hl(e, t) {
		ol[sl++] = ll, ol[sl++] = ul, ol[sl++] = cl, ll = t.id, ul = t.overflow, cl = e;
	}
	var gl = null, _l = null, K = !1, vl = null, yl = !1, bl = Error(i(519));
	function xl(e) {
		throw eu(tl(Error(i(418, 1 < arguments.length && arguments[1] !== void 0 && arguments[1] ? "text" : "HTML", "")), e)), bl;
	}
	function Sl(e) {
		var t = e.stateNode, n = e.type, r = e.memoizedProps;
		switch (t[hn] = e, t[gn] = r, n) {
			case "dialog":
				$("cancel", t), $("close", t);
				break;
			case "iframe":
			case "object":
			case "embed":
				$("load", t);
				break;
			case "video":
			case "audio":
				for (n = 0; n < v3.length; n++) $(v3[n], t);
				break;
			case "source":
				$("error", t);
				break;
			case "img":
			case "image":
			case "link":
				$("error", t), $("load", t);
				break;
			case "details":
				$("toggle", t);
				break;
			case "input":
				$("invalid", t), xr(t, r.value, r.defaultValue, r.checked, r.defaultChecked, r.type, r.name, !0);
				break;
			case "select":
				$("invalid", t);
				break;
			case "textarea": $("invalid", t), Tr(t, r.value, r.defaultValue, r.children);
		}
		typeof (n = r.children) != "string" && typeof n != "number" && typeof n != "bigint" || t.textContent === "" + n || !0 === r.suppressHydrationWarning || o6(t.textContent, n) ? (r.popover != null && ($("beforetoggle", t), $("toggle", t)), r.onScroll != null && $("scroll", t), r.onScrollEnd != null && $("scrollend", t), r.onClick != null && (t.onclick = si), t = !0) : t = !1, t || xl(e, !0);
	}
	function Cl(e) {
		for (gl = e.return; gl;) switch (gl.tag) {
			case 5:
			case 31:
			case 13:
				yl = !1;
				return;
			case 27:
			case 3:
				yl = !0;
				return;
			default: gl = gl.return;
		}
	}
	function wl(e) {
		if (e !== gl) return !1;
		if (!K) return Cl(e), K = !0, !1;
		var t = e.tag, n;
		if ((n = t !== 3 && t !== 27) && ((n = t === 5) && (n = e.type, n = n === "form" || n === "button" || y6(e.type, e.memoizedProps)), n = !n), n && _l && xl(e), Cl(e), t === 13) {
			if (e = e.memoizedState, !(e = e === null ? null : e.dehydrated)) throw Error(i(317));
			_l = p8(e);
		} else if (t === 31) {
			if (e = e.memoizedState, !(e = e === null ? null : e.dehydrated)) throw Error(i(317));
			_l = p8(e);
		} else t === 27 ? (t = _l, eb(e.type) ? (e = f8, f8 = null, _l = e) : _l = t) : _l = gl ? d8(e.stateNode.nextSibling) : null;
		return !0;
	}
	function Tl() {
		_l = gl = null, K = !1;
	}
	function El() {
		var e = vl;
		return e !== null && (Cy === null ? Cy = e : Cy.push.apply(Cy, e), vl = null), e;
	}
	function eu(e) {
		vl === null ? vl = [e] : vl.push(e);
	}
	var tu = he(null), nu = null, ru = null;
	function iu(e, t, n) {
		B(tu, t._currentValue), t._currentValue = n;
	}
	function au(e) {
		e._currentValue = tu.current, z(tu);
	}
	function ou(e, t, n) {
		for (; e !== null;) {
			var r = e.alternate;
			if ((e.childLanes & t) === t ? r !== null && (r.childLanes & t) !== t && (r.childLanes |= t) : (e.childLanes |= t, r !== null && (r.childLanes |= t)), e === n) break;
			e = e.return;
		}
	}
	function su(e, t, n, r) {
		var a = e.child;
		for (a !== null && (a.return = e); a !== null;) {
			var o = a.dependencies;
			if (o !== null) {
				var s = a.child;
				o = o.firstContext;
				e: for (; o !== null;) {
					var c = o;
					o = a;
					for (var l = 0; l < t.length; l++) if (c.context === t[l]) {
						o.lanes |= n, (c = o.alternate) !== null && (c.lanes |= n), ou(o.return, n, e), r || (s = null);
						break e;
					}
					o = c.next;
				}
			} else if (a.tag === 18) {
				if ((s = a.return) === null) throw Error(i(341));
				s.lanes |= n, (o = s.alternate) !== null && (o.lanes |= n), ou(s, n, e), s = null;
			} else a.tag === 13 && a.memoizedState !== null && a.memoizedState.dehydrated === null ? (a.lanes |= n, (s = a.alternate) !== null && (s.lanes |= n), ou(a.return, n, e), s = a.child, s = s === null ? null : s.sibling) : s = a.child;
			if (s !== null) s.return = a;
			else for (s = a; s !== null;) {
				if (s === e) {
					s = null;
					break;
				}
				if ((a = s.sibling) !== null) {
					a.return = s.return, s = a;
					break;
				}
				s = s.return;
			}
			a = s;
		}
	}
	function cu(e, t, n, r) {
		e = null;
		for (var a = t, o = !1; a !== null;) {
			if (!o) {
				if (a.flags & 524288) o = !0;
				else if (a.flags & 262144) break;
			}
			if (a.tag === 10) {
				var s = a.alternate;
				if (s === null) throw Error(i(387));
				if ((s = s.memoizedProps) !== null) {
					var c = a.type;
					ts(a.pendingProps.value, s.value) || (e === null ? e = [c] : e.push(c));
				}
			} else if (a === ye.current) {
				if ((s = a.alternate) === null) throw Error(i(387));
				s.memoizedState.memoizedState !== a.memoizedState.memoizedState && (e === null ? e = [Cx] : e.push(Cx));
			}
			a = a.return;
		}
		return e !== null && su(t, e, n, r), t.flags |= 262144, e !== null;
	}
	function lu(e) {
		for (e = e.firstContext; e !== null;) {
			if (!ts(e.context._currentValue, e.memoizedValue)) return !0;
			e = e.next;
		}
		return !1;
	}
	function uu(e) {
		nu = e, ru = null, (e = e.dependencies) !== null && (e.firstContext = null);
	}
	function du(e) {
		return pu(nu, e);
	}
	function fu(e, t) {
		return nu === null && uu(e), pu(e, t);
	}
	function pu(e, t) {
		var n = t._currentValue;
		if (t = {
			context: t,
			memoizedValue: n,
			next: null
		}, ru === null) {
			if (e === null) throw Error(i(308));
			ru = t, e.dependencies = {
				lanes: 0,
				firstContext: t
			}, e.flags |= 524288;
		} else ru = ru.next = t;
		return n;
	}
	var mu = typeof AbortController < "u" ? AbortController : function() {
		var e = [], t = this.signal = {
			aborted: !1,
			addEventListener: function(t, n) {
				e.push(n);
			}
		};
		this.abort = function() {
			t.aborted = !0, e.forEach(function(e) {
				return e();
			});
		};
	}, hu = t.unstable_scheduleCallback, gu = t.unstable_NormalPriority, _u = {
		$$typeof: M,
		Consumer: null,
		Provider: null,
		_currentValue: null,
		_currentValue2: null,
		_threadCount: 0
	};
	function vu() {
		return {
			controller: new mu(),
			data: /* @__PURE__ */ new Map(),
			refCount: 0
		};
	}
	function yu(e) {
		e.refCount--, e.refCount === 0 && hu(gu, function() {
			e.controller.abort();
		});
	}
	function bu(e, t) {
		if (e.pendingLanes & 4194048) {
			var n = e.transitionTypes;
			for (n === null && (n = e.transitionTypes = []), e = 0; e < t.length; e++) {
				var r = t[e];
				n.indexOf(r) === -1 && n.push(r);
			}
		}
	}
	var xu = null, Su = null, Cu = 0, wu = 0, Tu = null;
	function Eu() {
		if (--Cu === 0 && (xu = null, Su !== null)) {
			Tu !== null && (Tu.status = "fulfilled");
			var e = Su;
			Su = null, wu = 0, Tu = null;
			for (var t = 0; t < e.length; t++) (0, e[t])();
		}
	}
	function ed(e, t) {
		var n = [], r = {
			status: "pending",
			value: null,
			reason: null,
			then: function(e) {
				n.push(e);
			}
		};
		return e.then(function() {
			r.status = "fulfilled", r.value = t;
			for (var e = 0; e < n.length; e++) (0, n[e])(t);
		}, function(e) {
			for (r.status = "rejected", r.reason = e, e = 0; e < n.length; e++) (0, n[e])(void 0);
		}), r;
	}
	var td = L.S;
	L.S = function(e, t) {
		if (Ey = st(), typeof t == "object" && t && typeof t.then == "function" && function(e, t) {
			if (Su === null) {
				var n = Su = [];
				Cu = 0, wu = m3(), Tu = {
					status: "pending",
					value: void 0,
					then: function(e) {
						n.push(e);
					}
				};
			}
			return Cu++, t.then(Eu, Eu), t;
		}(e, t), xu !== null) for (var n = t3; n !== null;) bu(n, xu), n = n.next;
		if ((n = e.types) !== null) {
			for (var r = t3; r !== null;) bu(r, n), r = r.next;
			if (wu !== 0) {
				(r = xu) === null && (r = xu = []);
				for (var i = 0; i < n.length; i++) {
					var a = n[i];
					r.indexOf(a) === -1 && r.push(a);
				}
			}
		}
		td !== null && td(e, t);
	};
	var nd = he(null);
	function rd() {
		var e = nd.current;
		return e === null ? ly.pooledCache : e;
	}
	function id(e, t) {
		t === null ? B(nd, nd.current) : B(nd, t.pool);
	}
	function ad() {
		var e = rd();
		return e === null ? null : {
			parent: _u._currentValue,
			pool: e
		};
	}
	var od = Error(i(460)), sd = Error(i(474)), cd = Error(i(542)), ld = { then: function() {} };
	function ud(e) {
		return (e = e.status) === "fulfilled" || e === "rejected";
	}
	function dd(e, t, n) {
		switch ((n = e[n]) === void 0 ? e.push(t) : n !== t && (t.then(si, si), t = n), t.status) {
			case "fulfilled": return t.value;
			case "rejected": throw e = t.reason, hd(e), e === void 0 && !("reason" in t) ? Error(i(600)) : e;
			default:
				if (typeof t.status == "string") t.then(si, si);
				else {
					if ((e = ly) !== null && 100 < e.shellSuspendCounter) throw Error(i(482));
					e = t, e.status = "pending", e.then(function(e) {
						if (t.status === "pending") {
							var n = t;
							n.status = "fulfilled", n.value = e;
						}
					}, function(e) {
						if (t.status === "pending") {
							var n = t;
							n.status = "rejected", n.reason = e;
						}
					});
				}
				switch (t.status) {
					case "fulfilled": return t.value;
					case "rejected": throw e = t.reason, hd(e), e;
				}
				throw pd = t, od;
		}
	}
	function fd(e) {
		try {
			return (0, e._init)(e._payload);
		} catch (e) {
			throw typeof e == "object" && e && typeof e.then == "function" ? (pd = e, od) : e;
		}
	}
	var pd = null;
	function md() {
		if (pd === null) throw Error(i(459));
		var e = pd;
		return pd = null, e;
	}
	function hd(e) {
		if (e === od || e === cd) throw Error(i(483));
	}
	var gd = null, _d = 0;
	function vd(e) {
		var t = _d;
		return _d += 1, gd === null && (gd = []), dd(gd, e, t);
	}
	function yd(e, t) {
		t = t.props.ref, e.ref = t === void 0 ? null : t;
	}
	function bd(e, t) {
		throw t.$$typeof === E ? Error(i(525)) : (e = Object.prototype.toString.call(t), Error(i(31, e === "[object Object]" ? "object with keys {" + Object.keys(t).join(", ") + "}" : e)));
	}
	function xd(e) {
		function t(t, n) {
			if (e) {
				var r = t.deletions;
				r === null ? (t.deletions = [n], t.flags |= 16) : r.push(n);
			}
		}
		function n(n, r) {
			if (!e) return null;
			for (; r !== null;) t(n, r), r = r.sibling;
			return null;
		}
		function r(e) {
			for (var t = /* @__PURE__ */ new Map(); e !== null;) e.key === null ? t.set(e.index, e) : t.set(e.key, e), e = e.sibling;
			return t;
		}
		function a(e, t) {
			return e = xc(e, t), e.index = 0, e.sibling = null, e;
		}
		function o(t, n, r) {
			return t.index = r, e ? (r = t.alternate) === null ? (t.flags |= 0x8000002, n) : (r = r.index) < n ? (t.flags |= 2, n) : r : (t.flags |= 1048576, n);
		}
		function s(t) {
			return e && t.alternate === null && (t.flags |= 0x8000002), t;
		}
		function c(e, t, n, r) {
			return t = t === null || t.tag !== 6 ? Tc(n, e.mode, r) : a(t, n), t.return = e, t;
		}
		function l(e, t, n, r) {
			var i = n.type;
			return i === k ? (e = d(e, t, n.props.children, r, n.key), yd(e, n), e) : (t = t !== null && (t.elementType === i || typeof i == "object" && i && i.$$typeof === F && fd(i) === t.type) ? a(t, n.props) : Cc(n.type, n.key, n.props, null, e.mode, r), yd(t, n), t.return = e, t);
		}
		function u(e, t, n, r) {
			return t = t === null || t.tag !== 4 || t.stateNode.containerInfo !== n.containerInfo || t.stateNode.implementation !== n.implementation ? el(n, e.mode, r) : a(t, n.children || []), t.return = e, t;
		}
		function d(e, t, n, r, i) {
			return t = t === null || t.tag !== 7 ? wc(n, e.mode, r, i) : a(t, n), t.return = e, t;
		}
		function f(e, t, n) {
			if (typeof t == "string" && t !== "" || typeof t == "number" || typeof t == "bigint") return t = Tc("" + t, e.mode, n), t.return = e, t;
			if (typeof t == "object" && t) {
				switch (t.$$typeof) {
					case D: return n = Cc(t.type, t.key, t.props, null, e.mode, n), yd(n, t), n.return = e, n;
					case O: return t = el(t, e.mode, n), t.return = e, t;
					case F: return t = fd(t), f(e, t, n);
				}
				if (de(t) || ce(t)) return t = wc(t, e.mode, n, null), t.return = e, t;
				if (typeof t.then == "function") return f(e, vd(t), n);
				if (t.$$typeof === M) return f(e, fu(e, t), n);
				bd(e, t);
			}
			return null;
		}
		function p(e, t, n, r) {
			var i = t === null ? null : t.key;
			if (typeof n == "string" && n !== "" || typeof n == "number" || typeof n == "bigint") return i === null ? c(e, t, "" + n, r) : null;
			if (typeof n == "object" && n) {
				switch (n.$$typeof) {
					case D: return n.key === i ? l(e, t, n, r) : null;
					case O: return n.key === i ? u(e, t, n, r) : null;
					case F: return n = fd(n), p(e, t, n, r);
				}
				if (de(n) || ce(n)) return i === null ? d(e, t, n, r, null) : null;
				if (typeof n.then == "function") return p(e, t, vd(n), r);
				if (n.$$typeof === M) return p(e, t, fu(e, n), r);
				bd(e, n);
			}
			return null;
		}
		function m(e, t, n, r, i) {
			if (typeof r == "string" && r !== "" || typeof r == "number" || typeof r == "bigint") return e = e.get(n) || null, c(t, e, "" + r, i);
			if (typeof r == "object" && r) {
				switch (r.$$typeof) {
					case D: return e = e.get(r.key === null ? n : r.key) || null, l(t, e, r, i);
					case O: return e = e.get(r.key === null ? n : r.key) || null, u(t, e, r, i);
					case F: return r = fd(r), m(e, t, n, r, i);
				}
				if (de(r) || ce(r)) return e = e.get(n) || null, d(t, e, r, i, null);
				if (typeof r.then == "function") return m(e, t, n, vd(r), i);
				if (r.$$typeof === M) return m(e, t, n, fu(t, r), i);
				bd(t, r);
			}
			return null;
		}
		function h(c, l, u, d) {
			if (typeof u == "object" && u && u.type === k && u.key === null && u.props.ref === void 0 && (u = u.props.children), typeof u == "object" && u) {
				switch (u.$$typeof) {
					case D:
						e: {
							for (var g = u.key; l !== null;) {
								if (l.key === g) {
									if ((g = u.type) === k) {
										if (l.tag === 7) {
											n(c, l.sibling), d = a(l, u.props.children), yd(d, u), d.return = c, c = d;
											break e;
										}
									} else if (l.elementType === g || typeof g == "object" && g && g.$$typeof === F && fd(g) === l.type) {
										n(c, l.sibling), d = a(l, u.props), yd(d, u), d.return = c, c = d;
										break e;
									}
									n(c, l);
									break;
								}
								t(c, l), l = l.sibling;
							}
							d = u.type === k ? wc(u.props.children, c.mode, d, u.key) : Cc(u.type, u.key, u.props, null, c.mode, d), yd(d, u), d.return = c, c = d;
						}
						return s(c);
					case O:
						e: {
							for (g = u.key; l !== null;) {
								if (l.key === g) {
									if (l.tag === 4 && l.stateNode.containerInfo === u.containerInfo && l.stateNode.implementation === u.implementation) {
										n(c, l.sibling), d = a(l, u.children || []), d.return = c, c = d;
										break e;
									}
									n(c, l);
									break;
								}
								t(c, l), l = l.sibling;
							}
							d = el(u, c.mode, d), d.return = c, c = d;
						}
						return s(c);
					case F: return u = fd(u), h(c, l, u, d);
				}
				if (de(u)) return function(i, a, s, c) {
					for (var l = null, u = null, d = a, h = a = 0, g = null; d !== null && h < s.length; h++) {
						d.index > h ? (g = d, d = null) : g = d.sibling;
						var _ = p(i, d, s[h], c);
						if (_ === null) {
							d === null && (d = g);
							break;
						}
						e && d && _.alternate === null && t(i, d), a = o(_, a, h), u === null ? l = _ : u.sibling = _, u = _, d = g;
					}
					if (h === s.length) return n(i, d), K && dl(i, h), l;
					if (d === null) {
						for (; h < s.length; h++) (d = f(i, s[h], c)) !== null && (a = o(d, a, h), u === null ? l = d : u.sibling = d, u = d);
						return K && dl(i, h), l;
					}
					for (d = r(d); h < s.length; h++) (g = m(d, i, h, s[h], c)) !== null && (e && (_ = g.alternate) !== null && d.delete(_.key === null ? h : _.key), a = o(g, a, h), u === null ? l = g : u.sibling = g, u = g);
					return e && d.forEach(function(e) {
						return t(i, e);
					}), K && dl(i, h), l;
				}(c, l, u, d);
				if (ce(u)) {
					if (typeof (g = ce(u)) != "function") throw Error(i(150));
					return u = g.call(u), function(a, s, c, l) {
						if (c == null) throw Error(i(151));
						for (var u = null, d = null, h = s, g = s = 0, _ = null, v = c.next(); h !== null && !v.done; g++, v = c.next()) {
							h.index > g ? (_ = h, h = null) : _ = h.sibling;
							var y = p(a, h, v.value, l);
							if (y === null) {
								h === null && (h = _);
								break;
							}
							e && h && y.alternate === null && t(a, h), s = o(y, s, g), d === null ? u = y : d.sibling = y, d = y, h = _;
						}
						if (v.done) return n(a, h), K && dl(a, g), u;
						if (h === null) {
							for (; !v.done; g++, v = c.next()) (v = f(a, v.value, l)) !== null && (s = o(v, s, g), d === null ? u = v : d.sibling = v, d = v);
							return K && dl(a, g), u;
						}
						for (h = r(h); !v.done; g++, v = c.next()) (v = m(h, a, g, v.value, l)) !== null && (e && (_ = v.alternate) !== null && h.delete(_.key === null ? g : _.key), s = o(v, s, g), d === null ? u = v : d.sibling = v, d = v);
						return e && h.forEach(function(e) {
							return t(a, e);
						}), K && dl(a, g), u;
					}(c, l, u, d);
				}
				if (typeof u.then == "function") return h(c, l, vd(u), d);
				if (u.$$typeof === M) return h(c, l, fu(c, u), d);
				bd(c, u);
			}
			return typeof u == "string" && u !== "" || typeof u == "number" || typeof u == "bigint" ? (u = "" + u, l !== null && l.tag === 6 ? (n(c, l.sibling), d = a(l, u)) : (n(c, l), d = Tc(u, c.mode, d)), d.return = c, c = d, s(c)) : n(c, l);
		}
		return function(e, t, n, r) {
			try {
				_d = 0;
				var i = h(e, t, n, r);
				return gd = null, i;
			} catch (t) {
				if (t === od || t === cd) throw t;
				var a = yc(29, t, null, e.mode);
				return a.lanes = r, a.return = e, a;
			}
		};
	}
	var Sd = xd(!0), Cd = xd(!1), wd = !1;
	function Td(e) {
		e.updateQueue = {
			baseState: e.memoizedState,
			firstBaseUpdate: null,
			lastBaseUpdate: null,
			shared: {
				pending: null,
				lanes: 0,
				hiddenCallbacks: null
			},
			callbacks: null
		};
	}
	function Ed(e, t) {
		e = e.updateQueue, t.updateQueue === e && (t.updateQueue = {
			baseState: e.baseState,
			firstBaseUpdate: e.firstBaseUpdate,
			lastBaseUpdate: e.lastBaseUpdate,
			shared: e.shared,
			callbacks: null
		});
	}
	function ef(e) {
		return {
			lane: e,
			tag: 0,
			payload: null,
			callback: null,
			next: null
		};
	}
	function tf(e, t, n) {
		var r = e.updateQueue;
		if (r === null) return null;
		if (r = r.shared, X & 2) {
			var i = r.pending;
			return i === null ? t.next = t : (t.next = i.next, i.next = t), r.pending = t, t = gc(e), hc(e, null, n), t;
		}
		return fc(e, r, t, n), gc(e);
	}
	function nf(e, t, n) {
		if ((t = t.updateQueue) !== null && (t = t.shared, n & 4194048)) {
			var r = t.lanes;
			r &= e.pendingLanes, n |= r, t.lanes = n, cn(e, n);
		}
	}
	function rf(e, t) {
		var n = e.updateQueue, r = e.alternate;
		if (r !== null && (r = r.updateQueue, n === r)) {
			var i = null, a = null;
			if ((n = n.firstBaseUpdate) !== null) {
				do {
					var o = {
						lane: n.lane,
						tag: n.tag,
						payload: n.payload,
						callback: null,
						next: null
					};
					a === null ? i = a = o : a = a.next = o, n = n.next;
				} while (n !== null);
				a === null ? i = a = t : a = a.next = t;
			} else i = a = t;
			n = {
				baseState: r.baseState,
				firstBaseUpdate: i,
				lastBaseUpdate: a,
				shared: r.shared,
				callbacks: r.callbacks
			}, e.updateQueue = n;
		} else (e = n.lastBaseUpdate) === null ? n.firstBaseUpdate = t : e.next = t, n.lastBaseUpdate = t;
	}
	var af = !1;
	function of() {
		if (af) {
			var e = Tu;
			if (e !== null) throw e;
		}
	}
	function sf(e, t, n, r) {
		af = !1;
		var i = e.updateQueue;
		wd = !1;
		var a = i.firstBaseUpdate, o = i.lastBaseUpdate, s = i.shared.pending;
		if (s !== null) {
			i.shared.pending = null;
			var c = s, l = c.next;
			c.next = null, o === null ? a = l : o.next = l, o = c;
			var u = e.alternate;
			u !== null && (u = u.updateQueue, (s = u.lastBaseUpdate) !== o && (s === null ? u.firstBaseUpdate = l : s.next = l, u.lastBaseUpdate = c));
		}
		if (a !== null) {
			var d = i.baseState;
			o = 0, u = l = c = null, s = a;
			do {
				var f = s.lane & -536870913, p = f !== s.lane;
				if (p ? (Q & f) === f : (r & f) === f) {
					f !== 0 && f === wu && (af = !0), u !== null && (u = u.next = {
						lane: 0,
						tag: s.tag,
						payload: s.payload,
						callback: null,
						next: null
					});
					e: {
						var m = e, h = s;
						f = t;
						var g = n;
						switch (h.tag) {
							case 1:
								if (typeof (m = h.payload) == "function") {
									d = m.call(g, d, f);
									break e;
								}
								d = m;
								break e;
							case 3: m.flags = m.flags & -65537 | 128;
							case 0:
								if (m = h.payload, (f = typeof m == "function" ? m.call(g, d, f) : m) == null) break e;
								d = T({}, d, f);
								break e;
							case 2: wd = !0;
						}
					}
					(f = s.callback) !== null && (e.flags |= 64, p && (e.flags |= 8192), (p = i.callbacks) === null ? i.callbacks = [f] : p.push(f));
				} else p = {
					lane: f,
					tag: s.tag,
					payload: s.payload,
					callback: s.callback,
					next: null
				}, u === null ? (l = u = p, c = d) : u = u.next = p, o |= f;
				if ((s = s.next) === null) {
					if ((s = i.shared.pending) === null) break;
					p = s, s = p.next, p.next = null, i.lastBaseUpdate = p, i.shared.pending = null;
				}
			} while (1);
			u === null && (c = d), i.baseState = c, i.firstBaseUpdate = l, i.lastBaseUpdate = u, a === null && (i.shared.lanes = 0), _y |= o, e.lanes = o, e.memoizedState = d;
		}
	}
	function cf(e, t) {
		if (typeof e != "function") throw Error(i(191, e));
		e.call(t);
	}
	function lf(e, t) {
		var n = e.callbacks;
		if (n !== null) for (e.callbacks = null, e = 0; e < n.length; e++) cf(n[e], t);
	}
	var uf = he(null), df = he(0);
	function ff(e, t) {
		e = hy, B(df, e), B(uf, t), hy = e | t.baseLanes;
	}
	function pf() {
		B(df, hy), B(uf, uf.current);
	}
	function mf() {
		hy = df.current, z(uf), z(df);
	}
	var hf = he(null), gf = null;
	function _f(e) {
		var t = e.alternate;
		B(Sf, Sf.current & 1), B(hf, e), gf === null && (t === null || uf.current !== null || t.memoizedState !== null) && (gf = e);
	}
	function vf(e) {
		B(Sf, Sf.current), B(hf, e), gf === null && (gf = e);
	}
	function yf(e) {
		e.tag === 22 ? (B(Sf, Sf.current), B(hf, e), gf === null && (gf = e)) : bf();
	}
	function bf() {
		B(Sf, Sf.current), B(hf, hf.current);
	}
	function xf(e) {
		z(hf), gf === e && (gf = null), z(Sf);
	}
	var Sf = he(0);
	function Cf(e, t) {
		B(hf, hf.current), B(Sf, t);
	}
	function wf(e) {
		z(Sf), z(hf), gf === e && (gf = null);
	}
	function Tf(e) {
		for (var t = e; t !== null;) {
			if (t.tag === 13) {
				var n = t.memoizedState;
				if (n !== null && ((n = n.dehydrated) === null || c8(n) || l8(n))) return t;
			} else if (t.tag === 19 && t.memoizedProps.revealOrder !== "independent") {
				if (t.flags & 128) return t;
			} else if (t.child !== null) {
				t.child.return = t, t = t.child;
				continue;
			}
			if (t === e) break;
			for (; t.sibling === null;) {
				if (t.return === null || t.return === e) return null;
				t = t.return;
			}
			t.sibling.return = t.return, t = t.sibling;
		}
		return null;
	}
	var Ef = 0, q = null, J = null, ep = null, tp = !1, np = !1, rp = !1, ip = 0, ap = 0, op = null, sp = 0;
	function cp() {
		throw Error(i(321));
	}
	function lp(e, t) {
		if (t === null) return !1;
		for (var n = 0; n < t.length && n < e.length; n++) if (!ts(e[n], t[n])) return !1;
		return !0;
	}
	function up(e, t, n, r, i, a) {
		return Ef = a, q = t, t.memoizedState = null, t.updateQueue = null, t.lanes = 0, L.H = e === null || e.memoizedState === null ? Eh : eg, rp = !1, a = n(r, i), rp = !1, np && (a = fp(t, n, r, i)), dp(e), a;
	}
	function dp(e) {
		L.H = Th;
		var t = J !== null && J.next !== null;
		if (Ef = 0, ep = J = q = null, tp = !1, ap = 0, op = null, t) throw Error(i(300));
		e === null || _g || (e = e.dependencies) !== null && lu(e) && (_g = !0);
	}
	function fp(e, t, n, r) {
		q = e;
		var a = 0;
		do {
			if (np && (op = null), ap = 0, np = !1, 25 <= a) throw Error(i(301));
			if (a += 1, ep = J = null, e.updateQueue != null) {
				var o = e.updateQueue;
				o.lastEffect = null, o.events = null, o.stores = null, o.memoCache != null && (o.memoCache.index = 0);
			}
			L.H = tg, o = t(n, r);
		} while (np);
		return o;
	}
	function pp() {
		var e = L.H, t = e.useState()[0];
		return t = typeof t.then == "function" ? bp(t) : t, e = e.useState()[0], (J === null ? null : J.memoizedState) !== e && (q.flags |= 1024), t;
	}
	function mp() {
		var e = ip !== 0;
		return ip = 0, e;
	}
	function hp(e, t, n) {
		t.updateQueue = e.updateQueue, t.flags &= -2053, e.lanes &= ~n;
	}
	function gp(e) {
		if (tp) {
			for (e = e.memoizedState; e !== null;) {
				var t = e.queue;
				t !== null && (t.pending = null), e = e.next;
			}
			tp = !1;
		}
		Ef = 0, ep = J = q = null, np = !1, ap = ip = 0, op = null;
	}
	function _p() {
		var e = {
			memoizedState: null,
			baseState: null,
			baseQueue: null,
			queue: null,
			next: null
		};
		return ep === null ? q.memoizedState = ep = e : ep = ep.next = e, ep;
	}
	function vp() {
		if (J === null) {
			var e = q.alternate;
			e = e === null ? null : e.memoizedState;
		} else e = J.next;
		var t = ep === null ? q.memoizedState : ep.next;
		if (t !== null) ep = t, J = e;
		else {
			if (e === null) throw q.alternate === null ? Error(i(467)) : Error(i(310));
			J = e, e = {
				memoizedState: J.memoizedState,
				baseState: J.baseState,
				baseQueue: J.baseQueue,
				queue: J.queue,
				next: null
			}, ep === null ? q.memoizedState = ep = e : ep = ep.next = e;
		}
		return ep;
	}
	function yp() {
		return {
			lastEffect: null,
			events: null,
			stores: null,
			memoCache: null
		};
	}
	function bp(e) {
		var t = ap;
		return ap += 1, op === null && (op = []), e = dd(op, e, t), t = q, (ep === null ? t.memoizedState : ep.next) === null && (t = t.alternate, L.H = t === null || t.memoizedState === null ? Eh : eg), e;
	}
	function xp(e) {
		if (typeof e == "object" && e) {
			if (typeof e.then == "function") return bp(e);
			if (e.$$typeof === oe) return;
			if (e.$$typeof === M) return du(e);
		}
		throw Error(i(438, String(e)));
	}
	function Sp(e) {
		var t = null, n = q.updateQueue;
		if (n !== null && (t = n.memoCache), t == null) {
			var r = q.alternate;
			r !== null && (r = r.updateQueue) !== null && (r = r.memoCache) != null && (t = {
				data: r.data.map(function(e) {
					return e.slice();
				}),
				index: 0
			});
		}
		if (t ??= {
			data: [],
			index: 0
		}, n === null && (n = yp(), q.updateQueue = n), n.memoCache = t, (n = t.data[t.index]) === void 0) for (n = t.data[t.index] = Array(e), r = 0; r < e; r++) n[r] = ie;
		return t.index++, n;
	}
	function Cp(e, t) {
		return typeof t == "function" ? t(e) : t;
	}
	function wp(e) {
		return Tp(vp(), J, e);
	}
	function Tp(e, t, n) {
		var r = e.queue;
		if (r === null) throw Error(i(311));
		r.lastRenderedReducer = n;
		var a = e.baseQueue, o = r.pending;
		if (o !== null) {
			if (a !== null) {
				var s = a.next;
				a.next = o.next, o.next = s;
			}
			t.baseQueue = a = o, r.pending = null;
		}
		if (o = e.baseState, a === null) e.memoizedState = o;
		else {
			t = a.next;
			var c = s = null, l = null, u = t, d = !1;
			do {
				var f = u.lane & -536870913;
				if (f === u.lane ? (Ef & f) === f : (Q & f) === f) {
					var p = u.revertLane;
					if (p === 0) l !== null && (l = l.next = {
						lane: 0,
						revertLane: 0,
						gesture: null,
						action: u.action,
						hasEagerState: u.hasEagerState,
						eagerState: u.eagerState,
						next: null
					}), f === wu && (d = !0);
					else if ((Ef & p) === p) {
						u = u.next, p === wu && (d = !0);
						continue;
					} else f = {
						lane: 0,
						revertLane: u.revertLane,
						gesture: null,
						action: u.action,
						hasEagerState: u.hasEagerState,
						eagerState: u.eagerState,
						next: null
					}, l === null ? (c = l = f, s = o) : l = l.next = f, q.lanes |= p, _y |= p;
					f = u.action, rp && n(o, f), o = u.hasEagerState ? u.eagerState : n(o, f);
				} else p = {
					lane: f,
					revertLane: u.revertLane,
					gesture: u.gesture,
					action: u.action,
					hasEagerState: u.hasEagerState,
					eagerState: u.eagerState,
					next: null
				}, l === null ? (c = l = p, s = o) : l = l.next = p, q.lanes |= f, _y |= f;
				u = u.next;
			} while (u !== null && u !== t);
			if (l === null ? s = o : l.next = c, !ts(o, e.memoizedState) && (_g = !0, d && (n = Tu) !== null)) throw n;
			e.memoizedState = o, e.baseState = s, e.baseQueue = l, r.lastRenderedState = o;
		}
		return a === null && (r.lanes = 0), [e.memoizedState, r.dispatch];
	}
	function Ep(e) {
		var t = vp(), n = t.queue;
		if (n === null) throw Error(i(311));
		n.lastRenderedReducer = e;
		var r = n.dispatch, a = n.pending, o = t.memoizedState;
		if (a !== null) {
			n.pending = null;
			var s = a = a.next;
			do
				o = e(o, s.action), s = s.next;
			while (s !== a);
			ts(o, t.memoizedState) || (_g = !0), t.memoizedState = o, t.baseQueue === null && (t.baseState = o), n.lastRenderedState = o;
		}
		return [o, r];
	}
	function em(e, t, n) {
		var r = q, a = vp(), o = K;
		if (o) {
			if (n === void 0) throw Error(i(407));
			n = n();
		} else n = t();
		var s = !ts((J || a).memoizedState, n);
		if (s && (a.memoizedState = n, _g = !0), a = a.queue, Tm(rm.bind(null, r, a, e), [e]), e = a.getSnapshot !== t || s || ep !== null && !!(ep.memoizedState.tag & 1), bm(e ? 9 : 8, { destroy: void 0 }, nm.bind(null, r, a, n, t), null), e) {
			if (r.flags |= 2048, ly === null) throw Error(i(349));
			o || Ef & 127 || tm(r, t, n);
		}
		return n;
	}
	function tm(e, t, n) {
		e.flags |= 16384, e = {
			getSnapshot: t,
			value: n
		}, (t = q.updateQueue) === null ? (t = yp(), q.updateQueue = t, t.stores = [e]) : (n = t.stores) === null ? t.stores = [e] : n.push(e);
	}
	function nm(e, t, n, r) {
		t.value = n, t.getSnapshot = r, im(t) && am(e);
	}
	function rm(e, t, n) {
		return n(function() {
			im(t) && am(e);
		});
	}
	function im(e) {
		var t = e.getSnapshot;
		e = e.value;
		try {
			var n = t();
			return !ts(e, n);
		} catch {
			return !0;
		}
	}
	function am(e) {
		var t = mc(e, 2);
		t !== null && v2(t, e, 2);
	}
	function om(e) {
		var t = _p();
		if (typeof e == "function") {
			var n = e;
			if (e = n(), rp) {
				vt(!0);
				try {
					n();
				} finally {
					vt(!1);
				}
			}
		}
		return t.memoizedState = t.baseState = e, t.queue = {
			pending: null,
			lanes: 0,
			dispatch: null,
			lastRenderedReducer: Cp,
			lastRenderedState: e
		}, t;
	}
	function sm(e, t, n, r) {
		return e.baseState = n, Tp(e, J, typeof r == "function" ? r : Cp);
	}
	function cm(e, t, n, r, a) {
		if (Sh(e)) throw Error(i(485));
		if ((e = t.action) !== null) {
			var o = {
				payload: a,
				action: e,
				next: null,
				isTransition: !0,
				status: "pending",
				value: null,
				reason: null,
				listeners: [],
				then: function(e) {
					o.listeners.push(e);
				}
			};
			L.T === null ? o.isTransition = !1 : n(!0), r(o), (n = t.pending) === null ? (o.next = t.pending = o, lm(t, o)) : (o.next = n.next, t.pending = n.next = o);
		}
	}
	function lm(e, t) {
		var n = t.action, r = t.payload, i = e.state;
		if (t.isTransition) {
			var a = L.T, o = {};
			o.types = a === null ? null : a.types, L.T = o;
			try {
				var s = n(i, r), c = L.S;
				c !== null && c(o, s), um(e, t, s);
			} catch (n) {
				fm(e, t, n);
			} finally {
				a !== null && o.types !== null && (a.types = o.types), L.T = a;
			}
		} else try {
			a = n(i, r), um(e, t, a);
		} catch (n) {
			fm(e, t, n);
		}
	}
	function um(e, t, n) {
		typeof n == "object" && n && typeof n.then == "function" ? n.then(function(n) {
			dm(e, t, n);
		}, function(n) {
			return fm(e, t, n);
		}) : dm(e, t, n);
	}
	function dm(e, t, n) {
		t.status = "fulfilled", t.value = n, pm(t), e.state = n, (t = e.pending) !== null && ((n = t.next) === t ? e.pending = null : (n = n.next, t.next = n, lm(e, n)));
	}
	function fm(e, t, n) {
		var r = e.pending;
		if (e.pending = null, r !== null) {
			r = r.next;
			do
				t.status = "rejected", t.reason = n, pm(t), t = t.next;
			while (t !== r);
		}
		e.action = null;
	}
	function pm(e) {
		e = e.listeners;
		for (var t = 0; t < e.length; t++) (0, e[t])();
	}
	function mm(e, t) {
		return t;
	}
	function hm(e, t) {
		if (K) {
			var n = ly.formState;
			if (n !== null) {
				e: {
					var r = q;
					if (K) {
						if (_l) {
							t: {
								for (var i = _l, a = yl; i.nodeType !== 8;) if (!a || (i = d8(i.nextSibling)) === null) {
									i = null;
									break t;
								}
								a = i.data, i = a === "F!" || a === "F" ? i : null;
							}
							if (i) {
								_l = d8(i.nextSibling), r = i.data === "F!";
								break e;
							}
						}
						xl(r);
					}
					r = !1;
				}
				r && (t = n[0]);
			}
		}
		return n = _p(), n.memoizedState = n.baseState = t, r = {
			pending: null,
			lanes: 0,
			dispatch: null,
			lastRenderedReducer: mm,
			lastRenderedState: t
		}, n.queue = r, n = yh.bind(null, q, r), r.dispatch = n, r = om(!1), a = xh.bind(null, q, !1, r.queue), r = _p(), i = {
			state: t,
			dispatch: null,
			action: e,
			pending: null
		}, r.queue = i, n = cm.bind(null, q, i, a, n), i.dispatch = n, r.memoizedState = e, [
			t,
			n,
			!1
		];
	}
	function gm(e) {
		return _m(vp(), J, e);
	}
	function _m(e, t, n) {
		if (t = Tp(e, t, mm)[0], e = wp(Cp)[0], typeof t == "object" && t && typeof t.then == "function") try {
			var r = bp(t);
		} catch (e) {
			throw e === od ? cd : e;
		}
		else r = t;
		t = vp();
		var i = t.queue, a = i.dispatch;
		return n !== t.memoizedState && (q.flags |= 2048, bm(9, { destroy: void 0 }, vm.bind(null, i, n), null)), [
			r,
			a,
			e
		];
	}
	function vm(e, t) {
		e.action = t;
	}
	function ym(e) {
		var t = vp(), n = J;
		if (n !== null) return _m(t, n, e);
		vp(), t = t.memoizedState, n = vp();
		var r = n.queue.dispatch;
		return n.memoizedState = e, [
			t,
			r,
			!1
		];
	}
	function bm(e, t, n, r) {
		return e = {
			tag: e,
			create: n,
			deps: r,
			inst: t,
			next: null
		}, (t = q.updateQueue) === null && (t = yp(), q.updateQueue = t), (n = t.lastEffect) === null ? t.lastEffect = e.next = e : (r = n.next, n.next = e, e.next = r, t.lastEffect = e), e;
	}
	function xm() {
		return vp().memoizedState;
	}
	function Sm(e, t, n, r) {
		var i = _p();
		q.flags |= e, i.memoizedState = bm(1 | t, { destroy: void 0 }, n, r === void 0 ? null : r);
	}
	function Cm(e, t, n, r) {
		var i = vp();
		r = r === void 0 ? null : r;
		var a = i.memoizedState.inst;
		J !== null && r !== null && lp(r, J.memoizedState.deps) ? i.memoizedState = bm(t, a, n, r) : (q.flags |= e, i.memoizedState = bm(1 | t, a, n, r));
	}
	function wm(e, t) {
		Sm(8390656, 8, e, t);
	}
	function Tm(e, t) {
		Cm(2048, 8, e, t);
	}
	function Em(e) {
		var t = vp().memoizedState;
		return function(e) {
			q.flags |= 4;
			var t = q.updateQueue;
			if (t === null) t = yp(), q.updateQueue = t, t.events = [e];
			else {
				var n = t.events;
				n === null ? t.events = [e] : n.push(e);
			}
		}({
			ref: t,
			nextImpl: e
		}), function() {
			if (X & 2) throw Error(i(440));
			return t.impl.apply(void 0, arguments);
		};
	}
	function eh(e, t) {
		return Cm(4, 2, e, t);
	}
	function th(e, t) {
		return Cm(4, 4, e, t);
	}
	function nh(e, t) {
		if (typeof t == "function") {
			e = e();
			var n = t(e);
			return function() {
				typeof n == "function" ? n() : t(null);
			};
		}
		if (t != null) return e = e(), t.current = e, function() {
			t.current = null;
		};
	}
	function rh(e, t, n) {
		n = n == null ? null : n.concat([e]), Cm(4, 4, nh.bind(null, t, e), n);
	}
	function ih() {}
	function ah(e, t) {
		var n = vp();
		t = t === void 0 ? null : t;
		var r = n.memoizedState;
		return t !== null && lp(t, r[1]) ? r[0] : (n.memoizedState = [e, t], e);
	}
	function oh(e, t) {
		var n = vp();
		t = t === void 0 ? null : t;
		var r = n.memoizedState;
		if (t !== null && lp(t, r[1])) return r[0];
		if (r = e(), rp) {
			vt(!0);
			try {
				e();
			} finally {
				vt(!1);
			}
		}
		return n.memoizedState = [r, t], r;
	}
	function sh(e, t, n) {
		return n === void 0 || Ef & 0x40000000 && !(Q & 261930) ? e.memoizedState = t : (e.memoizedState = n, e = g2(), q.lanes |= e, _y |= e, n);
	}
	function ch(e, t, n, r) {
		return ts(n, t) ? n : uf.current === null ? !(Ef & 106) || Ef & 0x40000000 && !(Q & 261930) ? (_g = !0, e.memoizedState = n) : (e = g2(), q.lanes |= e, _y |= e, t) : (e = sh(e, n, r), ts(e, t) || (_g = !0), e);
	}
	function lh(e, t, n, r, i) {
		var a = R.p;
		R.p = a !== 0 && 8 > a ? a : 8;
		var o = L.T, s = {};
		s.types = o === null ? null : o.types, L.T = s, xh(e, !1, t, n);
		try {
			var c = i(), l = L.S;
			l !== null && l(s, c), typeof c == "object" && c && typeof c.then == "function" ? bh(e, t, ed(c, r), h2(e)) : bh(e, t, r, h2(e));
		} catch (n) {
			bh(e, t, {
				then: function() {},
				status: "rejected",
				reason: n
			}, h2());
		} finally {
			R.p = a, o !== null && s.types !== null && (o.types = s.types), L.T = o;
		}
	}
	function uh() {}
	function dh(e, t, n, r) {
		if (e.tag !== 5) throw Error(i(476));
		lh(e, fh(e).queue, t, fe, n === null ? uh : function() {
			return ph(e), n(r);
		});
	}
	function fh(e) {
		var t = e.memoizedState;
		if (t !== null) return t;
		t = {
			memoizedState: fe,
			baseState: fe,
			baseQueue: null,
			queue: {
				pending: null,
				lanes: 0,
				dispatch: null,
				lastRenderedReducer: Cp,
				lastRenderedState: fe
			},
			next: null
		};
		var n = {};
		return t.next = {
			memoizedState: n,
			baseState: n,
			baseQueue: null,
			queue: {
				pending: null,
				lanes: 0,
				dispatch: null,
				lastRenderedReducer: Cp,
				lastRenderedState: n
			},
			next: null
		}, e.memoizedState = t, (e = e.alternate) !== null && (e.memoizedState = t), t;
	}
	function ph(e) {
		var t = fh(e);
		t.next === null && (t = e.alternate.memoizedState), bh(e, t.next.queue, {}, h2());
	}
	function mh() {
		return du(Cx);
	}
	function hh() {
		return vp().memoizedState;
	}
	function gh() {
		return vp().memoizedState;
	}
	function _h(e) {
		for (var t = e.return; t !== null;) {
			switch (t.tag) {
				case 24:
				case 3:
					var n = h2();
					e = ef(n);
					var r = tf(t, e, n);
					r !== null && (v2(r, t, n), nf(r, t, n)), t = { cache: vu() }, e.payload = t;
					return;
			}
			t = t.return;
		}
	}
	function vh(e, t, n) {
		var r = h2();
		n = {
			lane: r,
			revertLane: 0,
			gesture: null,
			action: n,
			hasEagerState: !1,
			eagerState: null,
			next: null
		}, Sh(e) ? Ch(t, n) : (n = pc(e, t, n, r)) !== null && (v2(n, e, r), wh(n, t, r));
	}
	function yh(e, t, n) {
		bh(e, t, n, h2());
	}
	function bh(e, t, n, r) {
		var i = {
			lane: r,
			revertLane: 0,
			gesture: null,
			action: n,
			hasEagerState: !1,
			eagerState: null,
			next: null
		};
		if (Sh(e)) Ch(t, i);
		else {
			var a = e.alternate;
			if (e.lanes === 0 && (a === null || a.lanes === 0) && (a = t.lastRenderedReducer) !== null) try {
				var o = t.lastRenderedState, s = a(o, n);
				if (i.hasEagerState = !0, i.eagerState = s, ts(s, o)) return fc(e, t, i, 0), ly === null && dc(), !1;
			} catch {}
			if ((n = pc(e, t, i, r)) !== null) return v2(n, e, r), wh(n, t, r), !0;
		}
		return !1;
	}
	function xh(e, t, n, r) {
		if (r = {
			lane: 2,
			revertLane: m3(),
			gesture: null,
			action: r,
			hasEagerState: !1,
			eagerState: null,
			next: null
		}, Sh(e)) {
			if (t) throw Error(i(479));
		} else (t = pc(e, n, r, 2)) !== null && v2(t, e, 2);
	}
	function Sh(e) {
		var t = e.alternate;
		return e === q || t !== null && t === q;
	}
	function Ch(e, t) {
		np = tp = !0;
		var n = e.pending;
		n === null ? t.next = t : (t.next = n.next, n.next = t), e.pending = t;
	}
	function wh(e, t, n) {
		if (n & 4194048) {
			var r = t.lanes;
			r &= e.pendingLanes, n |= r, t.lanes = n, cn(e, n);
		}
	}
	var Th = {
		readContext: du,
		use: xp,
		useCallback: cp,
		useContext: cp,
		useEffect: cp,
		useImperativeHandle: cp,
		useLayoutEffect: cp,
		useInsertionEffect: cp,
		useMemo: cp,
		useReducer: cp,
		useRef: cp,
		useState: cp,
		useDebugValue: cp,
		useDeferredValue: cp,
		useTransition: cp,
		useSyncExternalStore: cp,
		useId: cp,
		useHostTransitionStatus: cp,
		useFormState: cp,
		useActionState: cp,
		useOptimistic: cp,
		useMemoCache: cp,
		useCacheRefresh: cp,
		useEffectEvent: cp
	}, Eh = {
		readContext: du,
		use: xp,
		useCallback: function(e, t) {
			return _p().memoizedState = [e, t === void 0 ? null : t], e;
		},
		useContext: du,
		useEffect: wm,
		useImperativeHandle: function(e, t, n) {
			n = n == null ? null : n.concat([e]), Sm(4194308, 4, nh.bind(null, t, e), n);
		},
		useLayoutEffect: function(e, t) {
			return Sm(4194308, 4, e, t);
		},
		useInsertionEffect: function(e, t) {
			Sm(4, 2, e, t);
		},
		useMemo: function(e, t) {
			var n = _p();
			t = t === void 0 ? null : t;
			var r = e();
			if (rp) {
				vt(!0);
				try {
					e();
				} finally {
					vt(!1);
				}
			}
			return n.memoizedState = [r, t], r;
		},
		useReducer: function(e, t, n) {
			var r = _p();
			if (n !== void 0) {
				var i = n(t);
				if (rp) {
					vt(!0);
					try {
						n(t);
					} finally {
						vt(!1);
					}
				}
			} else i = t;
			return r.memoizedState = r.baseState = i, e = {
				pending: null,
				lanes: 0,
				dispatch: null,
				lastRenderedReducer: e,
				lastRenderedState: i
			}, r.queue = e, e = e.dispatch = vh.bind(null, q, e), [r.memoizedState, e];
		},
		useRef: function(e) {
			var t = _p();
			return e = { current: e }, t.memoizedState = e;
		},
		useState: function(e) {
			e = om(e);
			var t = e.queue, n = yh.bind(null, q, t);
			return t.dispatch = n, [e.memoizedState, n];
		},
		useDebugValue: ih,
		useDeferredValue: function(e, t) {
			return sh(_p(), e, t);
		},
		useTransition: function() {
			var e = om(!1);
			return e = lh.bind(null, q, e.queue, !0, !1), _p().memoizedState = e, [!1, e];
		},
		useSyncExternalStore: function(e, t, n) {
			var r = q, a = _p();
			if (K) {
				if (n === void 0) throw Error(i(407));
				n = n();
			} else {
				if (n = t(), ly === null) throw Error(i(349));
				Q & 127 || tm(r, t, n);
			}
			a.memoizedState = n;
			var o = {
				value: n,
				getSnapshot: t
			};
			return a.queue = o, wm(rm.bind(null, r, o, e), [e]), r.flags |= 2048, bm(9, { destroy: void 0 }, nm.bind(null, r, o, n, t), null), n;
		},
		useId: function() {
			var e = _p(), t = ly.identifierPrefix;
			if (K) {
				var n = ul, r = ll;
				n = (r & ~(1 << 32 - yt(r) - 1)).toString(32) + n, t = "_" + t + "R_" + n, n = ip++, 0 < n && (t += "H" + n.toString(32)), t += "_";
			} else n = sp++, t = "_" + t + "r_" + n.toString(32) + "_";
			return e.memoizedState = t;
		},
		useHostTransitionStatus: mh,
		useFormState: hm,
		useActionState: hm,
		useOptimistic: function(e) {
			var t = _p();
			t.memoizedState = t.baseState = e;
			var n = {
				pending: null,
				lanes: 0,
				dispatch: null,
				lastRenderedReducer: null,
				lastRenderedState: null
			};
			return t.queue = n, t = xh.bind(null, q, !0, n), n.dispatch = t, [e, t];
		},
		useMemoCache: Sp,
		useCacheRefresh: function() {
			return _p().memoizedState = _h.bind(null, q);
		},
		useEffectEvent: function(e) {
			var t = _p(), n = { impl: e };
			return t.memoizedState = n, function() {
				if (X & 2) throw Error(i(440));
				return n.impl.apply(void 0, arguments);
			};
		}
	}, eg = {
		readContext: du,
		use: xp,
		useCallback: ah,
		useContext: du,
		useEffect: Tm,
		useImperativeHandle: rh,
		useInsertionEffect: eh,
		useLayoutEffect: th,
		useMemo: oh,
		useReducer: wp,
		useRef: xm,
		useState: function() {
			return wp(Cp);
		},
		useDebugValue: ih,
		useDeferredValue: function(e, t) {
			return ch(vp(), J.memoizedState, e, t);
		},
		useTransition: function() {
			var e = wp(Cp)[0], t = vp().memoizedState;
			return [typeof e == "boolean" ? e : bp(e), t];
		},
		useSyncExternalStore: em,
		useId: hh,
		useHostTransitionStatus: mh,
		useFormState: gm,
		useActionState: gm,
		useOptimistic: function(e, t) {
			return sm(vp(), J, e, t);
		},
		useMemoCache: Sp,
		useCacheRefresh: gh,
		useEffectEvent: Em
	}, tg = {
		readContext: du,
		use: xp,
		useCallback: ah,
		useContext: du,
		useEffect: Tm,
		useImperativeHandle: rh,
		useInsertionEffect: eh,
		useLayoutEffect: th,
		useMemo: oh,
		useReducer: Ep,
		useRef: xm,
		useState: function() {
			return Ep(Cp);
		},
		useDebugValue: ih,
		useDeferredValue: function(e, t) {
			var n = vp();
			return J === null ? sh(n, e, t) : ch(n, J.memoizedState, e, t);
		},
		useTransition: function() {
			var e = Ep(Cp)[0], t = vp().memoizedState;
			return [typeof e == "boolean" ? e : bp(e), t];
		},
		useSyncExternalStore: em,
		useId: hh,
		useHostTransitionStatus: mh,
		useFormState: ym,
		useActionState: ym,
		useOptimistic: function(e, t) {
			var n = vp();
			return J === null ? (n.baseState = e, [e, n.queue.dispatch]) : sm(n, J, e, t);
		},
		useMemoCache: Sp,
		useCacheRefresh: gh,
		useEffectEvent: Em
	};
	function ng(e, t, n, r) {
		t = e.memoizedState, n = n(r, t), n = n == null ? t : T({}, t, n), e.memoizedState = n, e.lanes === 0 && (e.updateQueue.baseState = n);
	}
	var rg = {
		enqueueSetState: function(e, t, n) {
			e = e._reactInternals;
			var r = h2(), i = ef(r);
			i.payload = t, n != null && (i.callback = n), (t = tf(e, i, r)) !== null && (v2(t, e, r), nf(t, e, r));
		},
		enqueueReplaceState: function(e, t, n) {
			e = e._reactInternals;
			var r = h2(), i = ef(r);
			i.tag = 1, i.payload = t, n != null && (i.callback = n), (t = tf(e, i, r)) !== null && (v2(t, e, r), nf(t, e, r));
		},
		enqueueForceUpdate: function(e, t) {
			e = e._reactInternals;
			var n = h2(), r = ef(n);
			r.tag = 2, t != null && (r.callback = t), (t = tf(e, r, n)) !== null && (v2(t, e, n), nf(t, e, n));
		}
	};
	function ig(e, t, n, r, i, a, o) {
		return typeof (e = e.stateNode).shouldComponentUpdate == "function" ? e.shouldComponentUpdate(r, a, o) : t.prototype && t.prototype.isPureReactComponent ? !ns(n, r) || !ns(i, a) : !0;
	}
	function ag(e, t, n, r) {
		e = t.state, typeof t.componentWillReceiveProps == "function" && t.componentWillReceiveProps(n, r), typeof t.UNSAFE_componentWillReceiveProps == "function" && t.UNSAFE_componentWillReceiveProps(n, r), t.state !== e && rg.enqueueReplaceState(t, t.state, null);
	}
	function og(e, t) {
		var n = t;
		if ("ref" in t) for (var r in n = {}, t) r !== "ref" && (n[r] = t[r]);
		if (e = e.defaultProps) for (var i in n === t && (n = T({}, n)), e) n[i] === void 0 && (n[i] = e[i]);
		return n;
	}
	function sg(e) {
		sc(e);
	}
	function cg(e) {
		console.error(e);
	}
	function lg(e) {
		sc(e);
	}
	function ug(e, t) {
		try {
			(0, e.onUncaughtError)(t.value, { componentStack: t.stack });
		} catch (e) {
			setTimeout(function() {
				throw e;
			});
		}
	}
	function dg(e, t, n) {
		try {
			(0, e.onCaughtError)(n.value, {
				componentStack: n.stack,
				errorBoundary: t.tag === 1 ? t.stateNode : null
			});
		} catch (e) {
			setTimeout(function() {
				throw e;
			});
		}
	}
	function fg(e, t, n) {
		return n = ef(n), n.tag = 3, n.payload = { element: null }, n.callback = function() {
			ug(e, t);
		}, n;
	}
	function pg(e) {
		return e = ef(e), e.tag = 3, e;
	}
	function mg(e, t, n, r) {
		var i = n.type.getDerivedStateFromError;
		if (typeof i == "function") {
			var a = r.value;
			e.payload = function() {
				return i(a);
			}, e.callback = function() {
				dg(t, n, r);
			};
		}
		var o = n.stateNode;
		o !== null && typeof o.componentDidCatch == "function" && (e.callback = function() {
			dg(t, n, r), typeof i != "function" && (n2 === null ? n2 = /* @__PURE__ */ new Set([this]) : n2.add(this));
			var e = r.stack;
			this.componentDidCatch(r.value, { componentStack: e === null ? "" : e });
		});
	}
	function hg(e, t, n, r, a) {
		if (n.flags |= 32768, typeof r == "object" && r && typeof r.then == "function") {
			if ((t = n.alternate) !== null && cu(t, n, a, !0), (n = hf.current) !== null) {
				switch (n.tag) {
					case 31:
					case 13:
					case 19: return gf === null ? r4() : n.alternate === null && gy === 0 && (gy = 3), n.flags &= -257, n.flags |= 65536, n.lanes = a, r === ld ? n.flags |= 16384 : ((t = n.updateQueue) === null ? n.updateQueue = /* @__PURE__ */ new Set([r]) : t.add(r), C4(e, r, a)), !1;
					case 22: return n.flags |= 65536, r === ld ? n.flags |= 16384 : ((t = n.updateQueue) === null ? (t = {
						transitions: null,
						markerInstances: null,
						retryQueue: /* @__PURE__ */ new Set([r])
					}, n.updateQueue = t) : (n = t.retryQueue) === null ? t.retryQueue = /* @__PURE__ */ new Set([r]) : n.add(r), C4(e, r, a)), !1;
				}
				throw Error(i(435, n.tag));
			}
			return C4(e, r, a), r4(), !1;
		}
		if (K) return (t = hf.current) === null ? (r !== bl && (t = Error(i(423), { cause: r }), eu(tl(t, n))), e = e.current.alternate, e.flags |= 65536, a &= -a, e.lanes |= a, r = tl(r, n), a = fg(e.stateNode, r, a), rf(e, a), gy !== 4 && (gy = 2)) : (!(t.flags & 65536) && (t.flags |= 256), t.flags |= 65536, t.lanes = a, r !== bl && (e = Error(i(422), { cause: r }), eu(tl(e, n)))), !1;
		var o = Error(i(520), { cause: r });
		if (o = tl(o, n), Sy === null ? Sy = [o] : Sy.push(o), gy !== 4 && (gy = 2), t === null) return !0;
		r = tl(r, n), n = t;
		do {
			switch (n.tag) {
				case 3: return n.flags |= 65536, e = a & -a, n.lanes |= e, e = fg(n.stateNode, r, e), rf(n, e), !1;
				case 1:
					if (t = n.type, o = n.stateNode, !(n.flags & 128) && (typeof t.getDerivedStateFromError == "function" || o !== null && typeof o.componentDidCatch == "function" && (n2 === null || !n2.has(o)))) return n.flags |= 65536, a &= -a, n.lanes |= a, a = pg(a), mg(a, e, n, r), rf(n, a), !1;
					break;
				case 22: if (n.memoizedState !== null) return n.flags |= 65536, !1;
			}
			n = n.return;
		} while (n !== null);
		return !1;
	}
	var gg = Error(i(461)), _g = !1;
	function vg(e, t, n, r) {
		t.child = e === null ? Cd(t, null, n, r) : Sd(t, e.child, n, r);
	}
	function yg(e, t, n, r, i) {
		n = n.render;
		var a = t.ref;
		if ("ref" in r) {
			var o = {};
			for (var s in r) s !== "ref" && (o[s] = r[s]);
		} else o = r;
		return uu(t), r = up(e, t, n, o, a, i), s = mp(), e !== null && !_g ? (hp(e, t, i), y_(e, t, i)) : (K && s && pl(t), t.flags |= 1, vg(e, t, r, i), t.child);
	}
	function bg(e, t, n, r, i) {
		if (e === null) {
			var a = n.type;
			return typeof a == "function" && !bc(a) && a.defaultProps === void 0 && n.compare === null ? (t.tag = 15, t.type = a, xg(e, t, a, r, i)) : (e = Cc(n.type, null, r, t, t.mode, i), e.ref = t.ref, e.return = t, t.child = e);
		}
		if (a = e.child, !b_(e, i)) {
			var o = a.memoizedProps;
			if (n = n.compare, n = n === null ? ns : n, n(o, r) && e.ref === t.ref) return y_(e, t, i);
		}
		return t.flags |= 1, e = xc(a, r), e.ref = t.ref, e.return = t, t.child = e;
	}
	function xg(e, t, n, r, i) {
		if (e !== null) {
			var a = e.memoizedProps;
			if (ns(a, r) && e.ref === t.ref) {
				if (_g = !1, t.pendingProps = r = a, b_(e, i)) e.flags & 131072 && (_g = !0);
				else return t.lanes = e.lanes, y_(e, t, i);
			}
		}
		return n_(e, t, n, r, i);
	}
	function Sg(e, t, n, r) {
		var i = r.children, a = e === null ? null : e.memoizedState;
		if (e === null && t.stateNode === null && (t.stateNode = {
			_visibility: 1,
			_pendingMarkers: null,
			_retryCache: null,
			_transitions: null
		}), r.mode === "hidden") {
			if (t.flags & 128) {
				if (a = a === null ? n : a.baseLanes | n, e !== null) {
					for (r = t.child = e.child, i = 0; r !== null;) i = i | r.lanes | r.childLanes, r = r.sibling;
					r = i & ~a;
				} else r = 0, t.child = null;
				return wg(e, t, a, n, r);
			}
			if (n & 536870912) t.memoizedState = {
				baseLanes: 0,
				cachePool: null
			}, e !== null && id(t, a === null ? null : a.cachePool), a === null ? pf() : ff(t, a), yf(t);
			else return r = t.lanes = 536870912, wg(e, t, a === null ? n : a.baseLanes | n, n, r);
		} else a === null ? (e !== null && id(t, null), pf(), bf()) : (id(t, a.cachePool), ff(t, a), bf(), t.memoizedState = null);
		return vg(e, t, i, n), t.child;
	}
	function Cg(e, t) {
		return e !== null && e.tag === 22 || t.stateNode !== null || (t.stateNode = {
			_visibility: 1,
			_pendingMarkers: null,
			_retryCache: null,
			_transitions: null
		}), t.sibling;
	}
	function wg(e, t, n, r, i) {
		var a = rd();
		return a = a === null ? null : {
			parent: _u._currentValue,
			pool: a
		}, t.memoizedState = {
			baseLanes: n,
			cachePool: a
		}, e !== null && id(t, null), pf(), yf(t), e !== null && cu(e, t, r, !0), t.childLanes = i, null;
	}
	function Tg(e, t) {
		return t = d_({
			mode: t.mode,
			children: t.children
		}, e.mode), t.ref = e.ref, e.child = t, t.return = e, t;
	}
	function Eg(e, t, n) {
		return Sd(t, e.child, null, n), e = Tg(t, t.pendingProps), e.flags |= 2, xf(t), t.memoizedState = null, e;
	}
	function e_(e, t, n) {
		var r = t.pendingProps, a = !!(t.flags & 128);
		if (t.flags &= -129, e === null) {
			if (K) {
				if (r.mode === "hidden") return e = Tg(t, r), t.lanes = 536870912, e.memoizedState = {
					baseLanes: 0,
					cachePool: null
				}, Cg(null, e);
				if (vf(t), (e = _l) ? (e = s8(e, yl), (e = e !== null && e.data === "&" ? e : null) !== null && (t.memoizedState = {
					dehydrated: e,
					treeContext: cl === null ? null : {
						id: ll,
						overflow: ul
					},
					retryLane: 536870912,
					hydrationErrors: null
				}, n = Ec(e), n.return = t, t.child = n, gl = t, _l = null)) : e = null, e === null) throw xl(t);
				return t.lanes = 536870912, null;
			}
			return Tg(t, r);
		}
		var o = e.memoizedState;
		if (o !== null) {
			var s = o.dehydrated;
			if (vf(t), a) {
				if (t.flags & 256) t.flags &= -257, t = Eg(e, t, n);
				else if (t.memoizedState !== null) t.child = e.child, t.flags |= 128, t = null;
				else throw Error(i(558));
			} else if (_g || cu(e, t, n, !1), a = (n & e.childLanes) !== 0, _g || a) {
				if (uf.current === null) {
					if ((r = ly) !== null && (s = ln(r, n)) !== 0 && s !== o.retryLane) throw o.retryLane = s, mc(e, s), v2(r, e, s), gg;
					r4();
				}
				t = Eg(e, t, n);
			} else e = o.treeContext, _l = d8(s.nextSibling), gl = t, K = !0, vl = null, yl = !1, e !== null && hl(t, e), t = Tg(t, r), t.flags |= 0x8001000;
			return t;
		}
		return e = xc(e.child, {
			mode: r.mode,
			children: r.children
		}), e.ref = t.ref, t.child = e, e.return = t, e;
	}
	function t_(e, t) {
		var n = t.ref;
		if (n === null) e !== null && e.ref !== null && (t.flags |= 4194816);
		else {
			if (typeof n != "function" && typeof n != "object") throw Error(i(284));
			(e === null || e.ref !== n) && (t.flags |= 4194816);
		}
	}
	function n_(e, t, n, r, i) {
		return uu(t), n = up(e, t, n, r, void 0, i), r = mp(), e !== null && !_g ? (hp(e, t, i), y_(e, t, i)) : (K && r && pl(t), t.flags |= 1, vg(e, t, n, i), t.child);
	}
	function r_(e, t, n, r, i, a) {
		return uu(t), t.updateQueue = null, n = fp(t, r, n, i), dp(e), r = mp(), e !== null && !_g ? (hp(e, t, a), y_(e, t, a)) : (K && r && pl(t), t.flags |= 1, vg(e, t, n, a), t.child);
	}
	function i_(e, t, n, r, i) {
		if (uu(t), t.stateNode === null) {
			var a = _c, o = n.contextType;
			typeof o == "object" && o && (a = du(o)), a = new n(r, a), t.memoizedState = a.state !== null && a.state !== void 0 ? a.state : null, a.updater = rg, t.stateNode = a, a._reactInternals = t, a = t.stateNode, a.props = r, a.state = t.memoizedState, a.refs = {}, Td(t), o = n.contextType, a.context = typeof o == "object" && o ? du(o) : _c, a.state = t.memoizedState, typeof (o = n.getDerivedStateFromProps) == "function" && (ng(t, n, o, r), a.state = t.memoizedState), typeof n.getDerivedStateFromProps == "function" || typeof a.getSnapshotBeforeUpdate == "function" || typeof a.UNSAFE_componentWillMount != "function" && typeof a.componentWillMount != "function" || (o = a.state, typeof a.componentWillMount == "function" && a.componentWillMount(), typeof a.UNSAFE_componentWillMount == "function" && a.UNSAFE_componentWillMount(), o !== a.state && rg.enqueueReplaceState(a, a.state, null), sf(t, r, a, i), of(), a.state = t.memoizedState), typeof a.componentDidMount == "function" && (t.flags |= 4194308), r = !0;
		} else if (e === null) {
			a = t.stateNode;
			var s = t.memoizedProps, c = og(n, s);
			a.props = c;
			var l = a.context, u = n.contextType;
			o = _c, typeof u == "object" && u && (o = du(u));
			var d = n.getDerivedStateFromProps;
			u = typeof d == "function" || typeof a.getSnapshotBeforeUpdate == "function", s = t.pendingProps !== s, u || typeof a.UNSAFE_componentWillReceiveProps != "function" && typeof a.componentWillReceiveProps != "function" || (s || l !== o) && ag(t, a, r, o), wd = !1;
			var f = t.memoizedState;
			a.state = f, sf(t, r, a, i), of(), l = t.memoizedState, s || f !== l || wd ? (typeof d == "function" && (ng(t, n, d, r), l = t.memoizedState), (c = wd || ig(t, n, c, r, f, l, o)) ? (u || typeof a.UNSAFE_componentWillMount != "function" && typeof a.componentWillMount != "function" || (typeof a.componentWillMount == "function" && a.componentWillMount(), typeof a.UNSAFE_componentWillMount == "function" && a.UNSAFE_componentWillMount()), typeof a.componentDidMount == "function" && (t.flags |= 4194308)) : (typeof a.componentDidMount == "function" && (t.flags |= 4194308), t.memoizedProps = r, t.memoizedState = l), a.props = r, a.state = l, a.context = o, r = c) : (typeof a.componentDidMount == "function" && (t.flags |= 4194308), r = !1);
		} else {
			a = t.stateNode, Ed(e, t), o = t.memoizedProps, u = og(n, o), a.props = u, d = t.pendingProps, f = a.context, l = n.contextType, c = _c, typeof l == "object" && l && (c = du(l)), s = n.getDerivedStateFromProps, (l = typeof s == "function" || typeof a.getSnapshotBeforeUpdate == "function") || typeof a.UNSAFE_componentWillReceiveProps != "function" && typeof a.componentWillReceiveProps != "function" || (o !== d || f !== c) && ag(t, a, r, c), wd = !1, f = t.memoizedState, a.state = f, sf(t, r, a, i), of();
			var p = t.memoizedState;
			o !== d || f !== p || wd || e !== null && e.dependencies !== null && lu(e.dependencies) ? (typeof s == "function" && (ng(t, n, s, r), p = t.memoizedState), (u = wd || ig(t, n, u, r, f, p, c) || e !== null && e.dependencies !== null && lu(e.dependencies)) ? (l || typeof a.UNSAFE_componentWillUpdate != "function" && typeof a.componentWillUpdate != "function" || (typeof a.componentWillUpdate == "function" && a.componentWillUpdate(r, p, c), typeof a.UNSAFE_componentWillUpdate == "function" && a.UNSAFE_componentWillUpdate(r, p, c)), typeof a.componentDidUpdate == "function" && (t.flags |= 4), typeof a.getSnapshotBeforeUpdate == "function" && (t.flags |= 1024)) : (typeof a.componentDidUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 4), typeof a.getSnapshotBeforeUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 1024), t.memoizedProps = r, t.memoizedState = p), a.props = r, a.state = p, a.context = c, r = u) : (typeof a.componentDidUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 4), typeof a.getSnapshotBeforeUpdate != "function" || o === e.memoizedProps && f === e.memoizedState || (t.flags |= 1024), r = !1);
		}
		return a = r, t_(e, t), r = !!(t.flags & 128), a || r ? (a = t.stateNode, n = r && typeof n.getDerivedStateFromError != "function" ? null : a.render(), t.flags |= 1, e !== null && r ? (t.child = Sd(t, e.child, null, i), t.child = Sd(t, null, n, i)) : vg(e, t, n, i), t.memoizedState = a.state, e = t.child) : e = y_(e, t, i), e;
	}
	function a_(e, t, n, r) {
		return Tl(), t.flags |= 256, vg(e, t, n, r), t.child;
	}
	var o_ = {
		dehydrated: null,
		treeContext: null,
		retryLane: 0,
		hydrationErrors: null
	};
	function s_(e) {
		return {
			baseLanes: e,
			cachePool: ad()
		};
	}
	function c_(e, t, n) {
		return e = e === null ? 0 : e.childLanes & ~n, t && (e |= by), e;
	}
	function l_(e, t, n) {
		var r = t.pendingProps, a = !1, o = !!(t.flags & 128), s;
		if ((s = o) || (s = e !== null && e.memoizedState === null ? !1 : !!(Sf.current & 2)), s && (a = !0, t.flags &= -129), s = !!(t.flags & 32), t.flags &= -33, e === null) {
			if (K) {
				if (a ? _f(t) : bf(), (e = _l) ? (e = s8(e, yl), (e = e !== null && e.data !== "&" ? e : null) !== null && (t.memoizedState = {
					dehydrated: e,
					treeContext: cl === null ? null : {
						id: ll,
						overflow: ul
					},
					retryLane: 536870912,
					hydrationErrors: null
				}, n = Ec(e), n.return = t, t.child = n, gl = t, _l = null)) : e = null, e === null) throw xl(t);
				return t.lanes = l8(e) ? 32 : 536870912, null;
			}
			return o = r.children, r = r.fallback, a ? (bf(), a = t.mode, o = d_({
				mode: "hidden",
				children: o
			}, a), r = wc(r, a, n, null), o.return = t, r.return = t, o.sibling = r, t.child = o, r = t.child, r.memoizedState = s_(n), r.childLanes = c_(e, s, n), t.memoizedState = o_, Cg(null, r)) : (_f(t), u_(t, o));
		}
		var c = e.memoizedState;
		if (c !== null) {
			var l = c.dehydrated;
			if (l !== null) return function(e, t, n, r, a, o, s, c) {
				if (n) return t.flags & 256 ? (_f(t), t.flags &= -257, f_(e, t, c)) : t.memoizedState === null ? (bf(), o = a.fallback, s = t.mode, a = d_({
					mode: "visible",
					children: a.children
				}, s), o = wc(o, s, c, null), o.flags |= 2, a.return = t, o.return = t, a.sibling = o, t.child = a, Sd(t, e.child, null, c), a = t.child, a.memoizedState = s_(c), a.childLanes = c_(e, r, c), t.memoizedState = o_, Cg(null, a)) : (bf(), t.child = e.child, t.flags |= 128, null);
				if (_f(t), l8(o)) {
					if (r = o.nextSibling && o.nextSibling.dataset) var l = r.dgst;
					return (r = l) !== "" && (a = Error(i(419)), a.stack = "", a.digest = r, eu({
						value: a,
						source: null,
						stack: null
					})), f_(e, t, c);
				}
				if (_g || cu(e, t, c, !1), r = (c & e.childLanes) !== 0, _g || r) {
					if (uf.current !== null) return f_(e, t, c);
					if ((r = ly) !== null && (a = ln(r, c)) !== 0 && a !== s.retryLane) throw s.retryLane = a, mc(e, a), v2(r, e, a), gg;
					return c8(o) || r4(), f_(e, t, c);
				}
				return c8(o) ? (t.flags |= 192, t.child = e.child, null) : (e = s.treeContext, _l = d8(o.nextSibling), gl = t, K = !0, vl = null, yl = !1, e !== null && hl(t, e), t = u_(t, a.children), t.flags |= 0x8001000, t);
			}(e, t, o, s, r, l, c, n);
		}
		return a ? (bf(), a = r.fallback, o = t.mode, c = e.child, l = c.sibling, r = xc(c, {
			mode: "hidden",
			children: r.children
		}), r.subtreeFlags = c.subtreeFlags & 0x47f00000, l === null ? (a = wc(a, o, n, null), a.flags |= 2) : a = xc(l, a), a.return = t, r.return = t, r.sibling = a, t.child = r, Cg(null, r), r = t.child, (a = e.child.memoizedState) === null ? a = s_(n) : ((o = a.cachePool) === null ? o = ad() : (c = _u._currentValue, o = o.parent === c ? o : {
			parent: c,
			pool: c
		}), a = {
			baseLanes: a.baseLanes | n,
			cachePool: o
		}), r.memoizedState = a, r.childLanes = c_(e, s, n), t.memoizedState = o_, Cg(e.child, r)) : (_f(t), n = e.child, e = n.sibling, n = xc(n, {
			mode: "visible",
			children: r.children
		}), n.return = t, n.sibling = null, e !== null && ((s = t.deletions) === null ? (t.deletions = [e], t.flags |= 16) : s.push(e)), t.child = n, t.memoizedState = null, n);
	}
	function u_(e, t) {
		return t = d_({
			mode: "visible",
			children: t
		}, e.mode), t.return = e, e.child = t;
	}
	function d_(e, t) {
		return e = yc(22, e, null, t), e.lanes = 0, e;
	}
	function f_(e, t, n) {
		return Sd(t, e.child, null, n), e = u_(t, t.pendingProps.children), e.flags |= 2, t.memoizedState = null, e;
	}
	function p_(e, t, n) {
		e.lanes |= t;
		var r = e.alternate;
		r !== null && (r.lanes |= t), ou(e.return, t, n);
	}
	function m_(e) {
		for (var t = null; e !== null;) {
			var n = e.alternate;
			n !== null && Tf(n) === null && (t = e), e = e.sibling;
		}
		return t;
	}
	function h_(e, t, n, r, i, a) {
		var o = e.memoizedState;
		o === null ? e.memoizedState = {
			isBackwards: t,
			rendering: null,
			renderingStartTime: 0,
			last: r,
			tail: n,
			tailMode: i,
			treeForkCount: a
		} : (o.isBackwards = t, o.rendering = null, o.renderingStartTime = 0, o.last = r, o.tail = n, o.tailMode = i, o.treeForkCount = a);
	}
	function g_(e) {
		var t = e.child;
		for (e.child = null; t !== null;) {
			var n = t.sibling;
			t.sibling = e.child, e.child = t, t = n;
		}
	}
	function __(e, t, n) {
		var r = t.pendingProps, i = r.revealOrder, a = r.tail;
		r = r.children;
		var o = Sf.current;
		if (t.flags & 128) return Cf(t, o), null;
		var s = !!(o & 2);
		if (s ? (o = o & 1 | 2, t.flags |= 128) : o &= 1, Cf(t, o), i === "backwards" && e !== null ? (g_(e), vg(e, t, r, n), g_(e)) : vg(e, t, r, n), r = K ? al : 0, !s && e !== null && e.flags & 128) e: for (e = t.child; e !== null;) {
			if (e.tag === 13) e.memoizedState !== null && p_(e, n, t);
			else if (e.tag === 19) p_(e, n, t);
			else if (e.child !== null) {
				e.child.return = e, e = e.child;
				continue;
			}
			if (e === t) break;
			for (; e.sibling === null;) {
				if (e.return === null || e.return === t) break e;
				e = e.return;
			}
			e.sibling.return = e.return, e = e.sibling;
		}
		switch (i) {
			case "backwards":
				(n = m_(t.child)) === null ? (i = t.child, t.child = null) : (i = n.sibling, n.sibling = null, g_(t)), h_(t, !0, i, null, a, r);
				break;
			case "unstable_legacy-backwards":
				for (n = null, i = t.child, t.child = null; i !== null;) {
					if ((e = i.alternate) !== null && Tf(e) === null) {
						t.child = i;
						break;
					}
					e = i.sibling, i.sibling = n, n = i, i = e;
				}
				h_(t, !0, n, null, a, r);
				break;
			case "together":
				h_(t, !1, null, null, void 0, r);
				break;
			case "independent":
				t.memoizedState = null;
				break;
			default: (n = m_(t.child)) === null ? (i = t.child, t.child = null) : (i = n.sibling, n.sibling = null), h_(t, !1, i, n, a, r);
		}
		return t.child;
	}
	function v_(e, t, n) {
		var r = t.pendingProps;
		return iu(t, t.type, r.value), vg(e, t, r.children, n), t.child;
	}
	function y_(e, t, n) {
		if (e !== null && (t.dependencies = e.dependencies), _y |= t.lanes, (n & t.childLanes) === 0) {
			if (e !== null) {
				if (cu(e, t, n, !1), (n & t.childLanes) === 0) return null;
			} else return null;
		}
		if (e !== null && t.child !== e.child) throw Error(i(153));
		if (t.child !== null) {
			for (e = t.child, n = xc(e, e.pendingProps), t.child = n, n.return = t; e.sibling !== null;) e = e.sibling, n = n.sibling = xc(e, e.pendingProps), n.return = t;
			n.sibling = null;
		}
		return t.child;
	}
	function b_(e, t) {
		return (e.lanes & t) !== 0 || !!((e = e.dependencies) !== null && lu(e));
	}
	function x_(e, t, n) {
		if (e !== null) {
			if (e.memoizedProps !== t.pendingProps) _g = !0;
			else {
				if (!b_(e, n) && !(t.flags & 128)) return _g = !1, function(e, t, n) {
					switch (t.tag) {
						case 3:
							be(t, t.stateNode.containerInfo), iu(t, _u, e.memoizedState.cache), Tl();
							break;
						case 27:
						case 5:
							Se(t);
							break;
						case 4:
							be(t, t.stateNode.containerInfo);
							break;
						case 10:
							iu(t, t.type, t.memoizedProps.value);
							break;
						case 31:
							if (t.memoizedState !== null) return t.flags |= 128, vf(t), null;
							break;
						case 13:
							var r = t.memoizedState;
							if (r !== null) {
								if (r.dehydrated !== null) return _f(t), t.flags |= 128, null;
								r = cu(e, t, n, !1);
								var i = t.child.childLanes;
								return r || (n & i) !== 0 ? l_(e, t, n) : (_f(t), (e = y_(e, t, n)) === null ? null : e.sibling);
							}
							_f(t);
							break;
						case 19:
							if (t.flags & 128) return __(e, t, n);
							if (i = !!(e.flags & 128), r = (n & t.childLanes) !== 0, r ||= (cu(e, t, n, !1), (n & t.childLanes) !== 0), i) {
								if (r) return __(e, t, n);
								t.flags |= 128;
							}
							if ((i = t.memoizedState) !== null && (i.rendering = null, i.tail = null, i.lastEffect = null), Cf(t, Sf.current), r) break;
							return null;
						case 22: return t.lanes = 0, Sg(e, t, n, t.pendingProps);
						case 24: iu(t, _u, e.memoizedState.cache);
					}
					return y_(e, t, n);
				}(e, t, n);
				_g = !!(e.flags & 131072);
			}
		} else _g = !1, K && t.flags & 1048576 && fl(t, al, t.index);
		switch (t.lanes = 0, t.tag) {
			case 16:
				e: {
					var r = t.pendingProps;
					if (e = fd(t.elementType), t.type = e, typeof e == "function") bc(e) ? (r = og(e, r), t.tag = 1, t = i_(null, t, e, r, n)) : (t.tag = 0, t = n_(null, t, e, r, n));
					else {
						if (e != null) {
							var a = e.$$typeof;
							if (a === N) {
								t.tag = 11, t = yg(null, t, e, r, n);
								break e;
							}
							if (a === ne) {
								t.tag = 14, t = bg(null, t, e, r, n);
								break e;
							}
							if (a === M) {
								t.tag = 10, t.type = e, t = v_(null, t, n);
								break e;
							}
						}
						throw t = ue(e) || e, Error(i(306, t, ""));
					}
				}
				return t;
			case 0: return n_(e, t, t.type, t.pendingProps, n);
			case 1: return r = t.type, a = og(r, t.pendingProps), i_(e, t, r, a, n);
			case 3:
				e: {
					if (be(t, t.stateNode.containerInfo), e === null) throw Error(i(387));
					r = t.pendingProps;
					var o = t.memoizedState;
					a = o.element, Ed(e, t), sf(t, r, null, n);
					var s = t.memoizedState;
					if (r = s.cache, iu(t, _u, r), r !== o.cache && su(t, [_u], n, !0), of(), r = s.element, o.isDehydrated) {
						if (o = {
							element: r,
							isDehydrated: !1,
							cache: s.cache
						}, t.updateQueue.baseState = o, t.memoizedState = o, t.flags & 256) {
							t = a_(e, t, r, n);
							break e;
						}
						if (r !== a) {
							a = tl(Error(i(424)), t), eu(a), t = a_(e, t, r, n);
							break e;
						}
						for (e = (e = t.stateNode.containerInfo).nodeType === 9 ? e.body : e.nodeName === "HTML" ? e.ownerDocument.body : e, _l = d8(e.firstChild), gl = t, K = !0, vl = null, yl = !0, n = Cd(t, null, r, n), t.child = n; n;) n.flags = n.flags & -3 | 0x8001000, n = n.sibling;
					} else {
						if (Tl(), r === a) {
							t = y_(e, t, n);
							break e;
						}
						vg(e, t, r, n);
					}
					t = t.child;
				}
				return t;
			case 26: return t_(e, t), e === null ? (n = w8(t.type, null, t.pendingProps, null)) ? t.memoizedState = n : K || (t.stateNode = v6(t.type, t.pendingProps, ve.current, t)) : t.memoizedState = w8(t.type, e.memoizedProps, t.pendingProps, e.memoizedState), null;
			case 27: return Se(t), e === null && K && (r = t.stateNode = h8(t.type, t.pendingProps, ve.current), gl = t, yl = !0, a = _l, eb(t.type) ? (f8 = a, _l = d8(r.firstChild)) : _l = a), vg(e, t, t.pendingProps.children, n), t_(e, t), e === null && (t.flags |= 4194304), t.child;
			case 5: return e === null && K && ((a = r = _l) && ((r = a8(r, t.type, t.pendingProps, yl)) === null ? a = !1 : (t.stateNode = r, gl = t, _l = d8(r.firstChild), yl = !1, a = !0)), a || xl(t)), Se(t), a = t.type, o = t.pendingProps, s = e === null ? null : e.memoizedProps, r = o.children, y6(a, o) ? r = null : s !== null && y6(a, s) && (t.flags |= 32), t.memoizedState !== null && (a = up(e, t, pp, null, null, n), Cx._currentValue = a), t_(e, t), vg(e, t, r, n), t.child;
			case 6: return e === null && K && ((e = n = _l) && ((n = o8(n, t.pendingProps, yl)) === null ? e = !1 : (t.stateNode = n, gl = t, _l = null, e = !0)), e || xl(t)), null;
			case 13: return l_(e, t, n);
			case 4: return be(t, t.stateNode.containerInfo), r = t.pendingProps, e === null ? t.child = Sd(t, null, r, n) : vg(e, t, r, n), t.child;
			case 11: return yg(e, t, t.type, t.pendingProps, n);
			case 7: return r = t.pendingProps, t_(e, t), vg(e, t, r, n), t.child;
			case 8:
			case 12: return vg(e, t, t.pendingProps.children, n), t.child;
			case 10: return v_(e, t, n);
			case 9: return a = t.type._context, r = t.pendingProps.children, uu(t), a = du(a), r = r(a), t.flags |= 1, vg(e, t, r, n), t.child;
			case 14: return bg(e, t, t.type, t.pendingProps, n);
			case 15: return xg(e, t, t.type, t.pendingProps, n);
			case 19: return __(e, t, n);
			case 31: return e_(e, t, n);
			case 22: return Sg(e, t, n, t.pendingProps);
			case 24: return uu(t), r = du(_u), e === null ? ((a = rd()) === null && (a = ly, o = vu(), a.pooledCache = o, o.refCount++, o !== null && (a.pooledCacheLanes |= n), a = o), t.memoizedState = {
				parent: r,
				cache: a
			}, Td(t), iu(t, _u, a)) : ((e.lanes & n) !== 0 && (Ed(e, t), sf(t, null, null, n), of()), a = e.memoizedState, o = t.memoizedState, a.parent === r ? (r = o.cache, iu(t, _u, r), r !== a.cache && su(t, [_u], n, !0)) : (a = {
				parent: r,
				cache: r
			}, t.memoizedState = a, t.lanes === 0 && (t.memoizedState = t.updateQueue.baseState = a), iu(t, _u, r))), vg(e, t, t.pendingProps.children, n), t.child;
			case 30: return t.stateNode === null && (t.stateNode = {
				autoName: null,
				paired: null,
				clones: null,
				ref: null
			}), (r = t.pendingProps).name != null && r.name !== "auto" ? t.flags |= e === null ? 18882560 : 18874368 : K && pl(t), e !== null && e.memoizedProps.name !== r.name ? t.flags |= 4194816 : t_(e, t), vg(e, t, r.children, n), t.child;
			case 29: throw t.pendingProps;
		}
		throw Error(i(156, t.tag));
	}
	function S_(e) {
		e.flags |= 4;
	}
	function C_(e, t, n, r, i) {
		var a;
		if ((a = !!(e.mode & 32)) && (a = n === null ? dx(t, r) : dx(t, r) && (r.src !== n.src || r.srcSet !== n.srcSet)), a) {
			if (e.flags |= 16777216, (i & 335544128) === i) {
				if (e.stateNode.complete) e.flags |= 8192;
				else if (e4()) e.flags |= 8192;
				else throw pd = ld, sd;
			}
		} else e.flags &= -16777217;
	}
	function w_(e, t) {
		if (t.type !== "stylesheet" || t.state.loading & 4) e.flags &= -16777217;
		else if (e.flags |= 16777216, !fx(t)) {
			if (e4()) e.flags |= 8192;
			else throw pd = ld, sd;
		}
	}
	function T_(e, t) {
		t !== null && (e.flags |= 4), e.flags & 16384 && (t = e.tag === 22 ? 536870912 : rn(), e.lanes |= t, xy |= t);
	}
	function E_(e, t) {
		if (!K) switch (e.tailMode) {
			case "visible": break;
			case "collapsed":
				for (var n = e.tail, r = null; n !== null;) n.alternate !== null && (r = n), n = n.sibling;
				r === null ? t || e.tail === null ? e.tail = null : e.tail.sibling = null : r.sibling = null;
				break;
			default:
				for (t = e.tail, n = null; t !== null;) t.alternate !== null && (n = t), t = t.sibling;
				n === null ? e.tail = null : n.sibling = null;
		}
	}
	function e1(e) {
		var t = e.alternate !== null && e.alternate.child === e.child, n = 0, r = 0;
		if (t) for (var i = e.child; i !== null;) n |= i.lanes | i.childLanes, r |= i.subtreeFlags & 0x47f00000, r |= i.flags & 0x47f00000, i.return = e, i = i.sibling;
		else for (i = e.child; i !== null;) n |= i.lanes | i.childLanes, r |= i.subtreeFlags, r |= i.flags, i.return = e, i = i.sibling;
		return e.subtreeFlags |= r, e.childLanes = n, t;
	}
	function t1(e, t, n) {
		var r = t.pendingProps;
		switch (ml(t), t.tag) {
			case 16:
			case 15:
			case 0:
			case 11:
			case 7:
			case 8:
			case 12:
			case 9:
			case 14:
			case 1: return e1(t), null;
			case 3: return n = t.stateNode, r = null, e !== null && (r = e.memoizedState.cache), t.memoizedState.cache !== r && (t.flags |= 2048), au(_u), xe(), n.pendingContext && (n.context = n.pendingContext, n.pendingContext = null), (e === null || e.child === null) && (wl(t) ? S_(t) : e === null || e.memoizedState.isDehydrated && !(t.flags & 256) || (t.flags |= 1024, El())), e1(t), null;
			case 26:
				var a = t.type, o = t.memoizedState;
				return e === null ? (S_(t), o === null ? (e1(t), C_(t, a, null, r, n)) : (e1(t), w_(t, o))) : o ? o === e.memoizedState ? (e1(t), t.flags &= -16777217) : (S_(t), e1(t), w_(t, o)) : ((e = e.memoizedProps) !== r && S_(t), e1(t), C_(t, a, e, r, n)), null;
			case 27:
				if (Ce(t), n = ve.current, a = t.type, e !== null && t.stateNode != null) e.memoizedProps !== r && S_(t);
				else {
					if (!r) {
						if (t.stateNode === null) throw Error(i(166));
						return e1(t), t.subtreeFlags &= -33554433, null;
					}
					e = ge.current, wl(t) ? Sl(t, e) : (e = h8(a, r, n), t.stateNode = e, S_(t));
				}
				return e1(t), t.subtreeFlags &= -33554433, null;
			case 5:
				if (Ce(t), a = t.type, e !== null && t.stateNode != null) e.memoizedProps !== r && S_(t);
				else {
					if (!r) {
						if (t.stateNode === null) throw Error(i(166));
						return e1(t), t.subtreeFlags &= -33554433, null;
					}
					if (o = ge.current, wl(t)) Sl(t, o);
					else {
						var s = h6(ve.current);
						switch (o) {
							case 1:
								o = s.createElementNS("http://www.w3.org/2000/svg", a);
								break;
							case 2:
								o = s.createElementNS("http://www.w3.org/1998/Math/MathML", a);
								break;
							default: switch (a) {
								case "svg":
									o = s.createElementNS("http://www.w3.org/2000/svg", a);
									break;
								case "math":
									o = s.createElementNS("http://www.w3.org/1998/Math/MathML", a);
									break;
								case "script":
									o = s.createElement("div"), o.innerHTML = "<script><\/script>", o = o.removeChild(o.firstChild);
									break;
								case "select":
									o = typeof r.is == "string" ? s.createElement("select", { is: r.is }) : s.createElement("select"), r.multiple ? o.multiple = !0 : r.size && (o.size = r.size);
									break;
								default: o = typeof r.is == "string" ? s.createElement(a, { is: r.is }) : s.createElement(a);
							}
						}
						o[hn] = t, o[gn] = r;
						e: for (s = t.child; s !== null;) {
							if (s.tag === 5 || s.tag === 6) o.appendChild(s.stateNode);
							else if (s.tag !== 4 && s.tag !== 27 && s.child !== null) {
								s.child.return = s, s = s.child;
								continue;
							}
							if (s === t) break;
							for (; s.sibling === null;) {
								if (s.return === null || s.return === t) break e;
								s = s.return;
							}
							s.sibling.return = s.return, s = s.sibling;
						}
						switch (t.stateNode = o, l6(o, a, r), a) {
							case "button":
							case "input":
							case "select":
							case "textarea":
								r = !!r.autoFocus;
								break;
							case "img":
								r = !0;
								break;
							default: r = !1;
						}
						r && S_(t);
					}
				}
				return e1(t), t.subtreeFlags &= -33554433, C_(t, t.type, e === null ? null : e.memoizedProps, t.pendingProps, n), null;
			case 6:
				if (e && t.stateNode != null) e.memoizedProps !== r && S_(t);
				else {
					if (typeof r != "string" && t.stateNode === null) throw Error(i(166));
					if (e = ve.current, wl(t)) {
						if (e = t.stateNode, n = t.memoizedProps, r = null, (a = gl) !== null) switch (a.tag) {
							case 27:
							case 5: r = a.memoizedProps;
						}
						e[hn] = t, (e = !!(e.nodeValue === n || r !== null && !0 === r.suppressHydrationWarning || o6(e.nodeValue, n))) || xl(t, !0);
					} else e = h6(e).createTextNode(r), e[hn] = t, t.stateNode = e;
				}
				return e1(t), null;
			case 31:
				if (n = t.memoizedState, e === null || e.memoizedState !== null) {
					if (r = wl(t), n !== null) {
						if (e === null) {
							if (!r) throw Error(i(318));
							if (e = t.memoizedState, !(e = e === null ? null : e.dehydrated)) throw Error(i(557));
							e[hn] = t;
						} else Tl(), !(t.flags & 128) && (t.memoizedState = null), t.flags |= 4;
						e1(t), e = !1;
					} else n = El(), e !== null && e.memoizedState !== null && (e.memoizedState.hydrationErrors = n), e = !0;
					if (!e) return t.flags & 256 ? (xf(t), t) : (xf(t), null);
					if (t.flags & 128) throw Error(i(558));
				}
				return e1(t), null;
			case 13:
				if (r = t.memoizedState, e === null || e.memoizedState !== null && e.memoizedState.dehydrated !== null) {
					if (a = wl(t), r !== null && r.dehydrated !== null) {
						if (e === null) {
							if (!a) throw Error(i(318));
							if (a = t.memoizedState, !(a = a === null ? null : a.dehydrated)) throw Error(i(317));
							a[hn] = t;
						} else Tl(), !(t.flags & 128) && (t.memoizedState = null), t.flags |= 4;
						e1(t), a = !1;
					} else a = El(), e !== null && e.memoizedState !== null && (e.memoizedState.hydrationErrors = a), a = !0;
					if (!a) return t.flags & 256 ? (xf(t), t) : (xf(t), null);
				}
				return xf(t), t.flags & 128 ? (t.lanes = n, t) : (n = r !== null, e = e !== null && e.memoizedState !== null, n && (r = t.child, a = null, r.alternate !== null && r.alternate.memoizedState !== null && r.alternate.memoizedState.cachePool !== null && (a = r.alternate.memoizedState.cachePool.pool), o = null, r.memoizedState !== null && r.memoizedState.cachePool !== null && (o = r.memoizedState.cachePool.pool), o !== a && (r.flags |= 2048)), n !== e && n && (t.child.flags |= 8192), T_(t, t.updateQueue), e1(t), null);
			case 4: return xe(), e === null && C3(t.stateNode.containerInfo), t.flags |= 67108864, e1(t), null;
			case 10: return au(t.type), e1(t), null;
			case 19:
				if (wf(t), (r = t.memoizedState) === null) return e1(t), null;
				if (a = !!(t.flags & 128), (o = r.rendering) === null) {
					if (a) E_(r, !1);
					else {
						if (gy !== 0 || e !== null && e.flags & 128) for (e = t.child; e !== null;) {
							if ((o = Tf(e)) !== null) {
								for (t.flags |= 128, E_(r, !1), e = o.updateQueue, t.updateQueue = e, T_(t, e), t.subtreeFlags = 0, e = n, n = t.child; n !== null;) Sc(n, e), n = n.sibling;
								return Cf(t, Sf.current & 1 | 2), K && dl(t, r.treeForkCount), t.child;
							}
							e = e.sibling;
						}
						r.tail !== null && st() > e2 && (t.flags |= 128, a = !0, E_(r, !1), t.lanes = 4194304);
					}
				} else {
					if (!a) {
						if ((e = Tf(o)) !== null) {
							if (t.flags |= 128, a = !0, e = e.updateQueue, t.updateQueue = e, T_(t, e), E_(r, !0), r.tail === null && r.tailMode !== "collapsed" && r.tailMode !== "visible" && !o.alternate && !K) return e1(t), null;
						} else 2 * st() - r.renderingStartTime > e2 && n !== 536870912 && (t.flags |= 128, a = !0, E_(r, !1), t.lanes = 4194304);
					}
					r.isBackwards ? (o.sibling = t.child, t.child = o) : ((e = r.last) === null ? t.child = o : e.sibling = o, r.last = o);
				}
				if (r.tail !== null) {
					e = r.tail;
					e: {
						for (n = e; n !== null;) {
							if (n.alternate !== null) {
								n = !1;
								break e;
							}
							n = n.sibling;
						}
						n = !0;
					}
					return r.rendering = e, r.tail = e.sibling, r.renderingStartTime = st(), e.sibling = null, o = Sf.current, o = a ? o & 1 | 2 : o & 1, r.tailMode === "visible" || r.tailMode === "collapsed" || !n || K ? Cf(t, o) : (n = o, B(hf, t), B(Sf, n), gf === null && (gf = t)), K && dl(t, r.treeForkCount), e;
				}
				return e1(t), null;
			case 22:
			case 23: return xf(t), mf(), r = t.memoizedState !== null, e === null ? r && (t.flags |= 8192) : e.memoizedState !== null !== r && (t.flags |= 8192), r ? n & 536870912 && !(t.flags & 128) && (e1(t), t.subtreeFlags & 6 && (t.flags |= 8192)) : e1(t), (n = t.updateQueue) !== null && T_(t, n.retryQueue), n = null, e !== null && e.memoizedState !== null && e.memoizedState.cachePool !== null && (n = e.memoizedState.cachePool.pool), r = null, t.memoizedState !== null && t.memoizedState.cachePool !== null && (r = t.memoizedState.cachePool.pool), r !== n && (t.flags |= 2048), e !== null && z(nd), null;
			case 24: return n = null, e !== null && (n = e.memoizedState.cache), t.memoizedState.cache !== n && (t.flags |= 2048), au(_u), e1(t), null;
			case 25: return null;
			case 30: return t.flags |= 33554432, e1(t), null;
		}
		throw Error(i(156, t.tag));
	}
	function n1(e, t) {
		switch (ml(t), t.tag) {
			case 1: return (e = t.flags) & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 3: return au(_u), xe(), (e = t.flags) & 65536 && !(e & 128) ? (t.flags = e & -65537 | 128, t) : null;
			case 26:
			case 27:
			case 5: return Ce(t), null;
			case 31:
				if (t.memoizedState !== null) {
					if (xf(t), t.alternate === null) throw Error(i(340));
					Tl();
				}
				return (e = t.flags) & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 13:
				if (xf(t), (e = t.memoizedState) !== null && e.dehydrated !== null) {
					if (t.alternate === null) throw Error(i(340));
					Tl();
				}
				return (e = t.flags) & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 19: return wf(t), (e = t.flags) & 65536 ? (t.flags = e & -65537 | 128, (e = t.memoizedState) !== null && (e.rendering = null, e.tail = null), t.flags |= 4, t) : null;
			case 4: return xe(), null;
			case 10: return au(t.type), null;
			case 22:
			case 23: return xf(t), mf(), e !== null && z(nd), (e = t.flags) & 65536 ? (t.flags = e & -65537 | 128, t) : null;
			case 24: return au(_u), null;
			default: return null;
		}
	}
	function r1(e, t) {
		switch (ml(t), t.tag) {
			case 3:
				au(_u), xe();
				break;
			case 26:
			case 27:
			case 5:
				Ce(t);
				break;
			case 4:
				xe();
				break;
			case 31:
				t.memoizedState !== null && xf(t);
				break;
			case 13:
				xf(t);
				break;
			case 19:
				wf(t);
				break;
			case 10:
				au(t.type);
				break;
			case 22:
			case 23:
				xf(t), mf(), e !== null && z(nd);
				break;
			case 24: au(_u);
		}
	}
	function i1(e, t) {
		try {
			var n = t.updateQueue, r = n === null ? null : n.lastEffect;
			if (r !== null) {
				var i = r.next;
				n = i;
				do {
					if ((n.tag & e) === e) {
						r = void 0;
						var a = n.create, o = n.inst;
						r = a(), o.destroy = r;
					}
					n = n.next;
				} while (n !== i);
			}
		} catch (e) {
			S4(t, t.return, e);
		}
	}
	function a1(e, t, n) {
		try {
			var r = t.updateQueue, i = r === null ? null : r.lastEffect;
			if (i !== null) {
				var a = i.next;
				r = a;
				do {
					if ((r.tag & e) === e) {
						var o = r.inst, s = o.destroy;
						if (s !== void 0) {
							o.destroy = void 0, i = t;
							var c = n, l = s;
							try {
								l();
							} catch (e) {
								S4(i, c, e);
							}
						}
					}
					r = r.next;
				} while (r !== a);
			}
		} catch (e) {
			S4(t, t.return, e);
		}
	}
	function o1(e) {
		var t = e.updateQueue;
		if (t !== null) {
			var n = e.stateNode;
			try {
				lf(t, n);
			} catch (t) {
				S4(e, e.return, t);
			}
		}
	}
	function s1(e, t, n) {
		n.props = og(e.type, e.memoizedProps), n.state = e.memoizedState;
		try {
			n.componentWillUnmount();
		} catch (n) {
			S4(e, t, n);
		}
	}
	function c1(e, t) {
		try {
			var n = e.ref;
			if (n !== null) {
				switch (e.tag) {
					case 26:
					case 27:
					case 5:
						var r = e.stateNode;
						break;
					case 30:
						var i = e.stateNode, a = ic(e.memoizedProps, i);
						(i.ref === null || i.ref.name !== a) && (i.ref = db(a)), r = i.ref;
						break;
					case 7:
						if (e.stateNode === null) {
							var o = new fb(e);
							d(e.child, !1, e8, o, void 0, void 0), e.stateNode = o;
						}
						r = e.stateNode;
						break;
					default: r = e.stateNode;
				}
				typeof n == "function" ? e.refCleanup = n(r) : n.current = r;
			}
		} catch (n) {
			S4(e, t, n);
		}
	}
	function l1(e, t) {
		var n = e.ref, r = e.refCleanup;
		if (n !== null) {
			if (typeof r == "function") try {
				r();
			} catch (n) {
				S4(e, t, n);
			} finally {
				e.refCleanup = null, (e = e.alternate) != null && (e.refCleanup = null);
			}
			else if (typeof n == "function") try {
				n(null);
			} catch (n) {
				S4(e, t, n);
			}
			else n.current = null;
		}
	}
	function u1(e, t) {
		if ((e.tag === 5 || e.tag === 27 || e.tag === 6) && e.alternate === null && t !== null) for (var n = 0; n < t.length; n++) n8(e.stateNode, t[n]);
	}
	function d1(e) {
		for (var t = e.return; t !== null && (m1(t) && n8(e.stateNode, t.stateNode), !p1(t));) t = t.return;
	}
	function f1(e) {
		for (var t = e.return; t !== null && (m1(t) && r8(e.stateNode, t.stateNode), !p1(t));) t = t.return;
	}
	function p1(e) {
		return e.tag === 5 || e.tag === 3 || e.tag === 27;
	}
	function m1(e) {
		return e && e.tag === 7 && e.stateNode !== null;
	}
	function h1(e) {
		var t = e.type, n = e.memoizedProps, r = e.stateNode;
		try {
			switch (t) {
				case "button":
				case "input":
				case "select":
				case "textarea":
					n.autoFocus && r.focus();
					break;
				case "img": n.src ? r.src = n.src : n.srcSet && (r.srcset = n.srcSet);
			}
		} catch (t) {
			S4(e, e.return, t);
		}
	}
	function g1(e, t, n) {
		try {
			var r = e.stateNode;
			d6(r, e.type, n, t), r[gn] = t;
		} catch (t) {
			S4(e, e.return, t);
		}
	}
	function _1(e) {
		return e.tag === 5 || e.tag === 3 || e.tag === 26 || e.tag === 27 && eb(e.type) || e.tag === 4;
	}
	function v1(e) {
		e: for (;;) {
			for (; e.sibling === null;) {
				if (e.return === null || _1(e.return)) return null;
				e = e.return;
			}
			for (e.sibling.return = e.return, e = e.sibling; e.tag !== 5 && e.tag !== 6 && e.tag !== 18;) {
				if (e.tag === 27 && eb(e.type) || e.flags & 2 || e.child === null || e.tag === 4) continue e;
				e.child.return = e, e = e.child;
			}
			if (!(e.flags & 2)) return e.stateNode;
		}
	}
	function y1(e, t, n, r) {
		var i = e.tag;
		if (i === 5 || i === 6) i = e.stateNode, t ? (n.nodeType === 9 ? n.body : n.nodeName === "HTML" ? n.ownerDocument.body : n).insertBefore(i, t) : ((t = n.nodeType === 9 ? n.body : n.nodeName === "HTML" ? n.ownerDocument.body : n).appendChild(i), (n = n._reactRootContainer) != null || t.onclick !== null || (t.onclick = si)), u1(e, r), W = !0;
		else if (i !== 4 && (i === 27 && (u1(e, r), r = null, eb(e.type) && (n = e.stateNode, t = null)), (e = e.child) !== null)) for (y1(e, t, n, r), e = e.sibling; e !== null;) y1(e, t, n, r), e = e.sibling;
	}
	function b1(e, t, n, r) {
		var i = e.tag;
		if (i === 5 || i === 6) i = e.stateNode, t ? n.insertBefore(i, t) : n.appendChild(i), u1(e, r), W = !0;
		else if (i !== 4 && (i === 27 && (u1(e, r), r = null, eb(e.type) && (n = e.stateNode)), (e = e.child) !== null)) for (b1(e, t, n, r), e = e.sibling; e !== null;) b1(e, t, n, r), e = e.sibling;
	}
	function x1(e) {
		var t = e.stateNode, n = e.memoizedProps;
		try {
			for (var r = e.type, i = t.attributes; i.length;) t.removeAttributeNode(i[0]);
			l6(t, r, n), t[hn] = e, t[gn] = n;
		} catch (t) {
			S4(e, e.return, t);
		}
	}
	var S1 = !1, C1 = null;
	function w1(e) {
		(e.tag === 30 || e.subtreeFlags & 33554432) && (S1 = !0);
	}
	var T1 = null;
	function E1() {
		var e = T1;
		return T1 = null, e;
	}
	var e0 = 0;
	function t0(e, t, n, r, i) {
		return e0 = 0, n0(e.child, t, n, r, i);
	}
	function n0(e, t, n, r, i) {
		for (var a = !1; e !== null;) {
			if (e.tag === 5) {
				var o = e.stateNode;
				if (r !== null) {
					var s = ob(o);
					r.push(s), s.view && (a = !0);
				} else a || ob(o).view && (a = !0);
				S1 = !0, rb(o, e0 === 0 ? t : t + "_" + e0, n), e0++;
			} else e.tag === 22 && e.memoizedState !== null || e.tag === 30 && i || n0(e.child, t, n, r, i) && (a = !0);
			e = e.sibling;
		}
		return a;
	}
	function r0(e, t) {
		for (; e !== null;) e.tag === 5 ? ib(e.stateNode, e.memoizedProps) : e.tag === 22 && e.memoizedState !== null || e.tag === 30 && t || r0(e.child, t), e = e.sibling;
	}
	function i0(e) {
		if (e.subtreeFlags & 18874368) for (e = e.child; e !== null;) {
			if ((e.tag !== 22 || e.memoizedState === null) && (i0(e), e.tag === 30 && e.flags & 18874368 && e.stateNode.paired)) {
				var t = e.memoizedProps;
				if (t.name == null || t.name === "auto") throw Error(i(544));
				var n = t.name;
				(t = oc(t.default, t.share)) !== "none" && (t0(e, n, t, null, !1) || r0(e.child, !1));
			}
			e = e.sibling;
		}
	}
	function a0(e, t) {
		if (e.tag === 30) {
			var n = e.stateNode, r = e.memoizedProps, i = ic(r, n), a = oc(r.default, n.paired ? r.share : r.enter);
			a === "none" ? i0(e) : t0(e, i, a, null, !1) ? (i0(e), n.paired || t || _2(e, r.onEnter)) : r0(e.child, !1);
		} else if (e.subtreeFlags & 33554432) for (e = e.child; e !== null;) a0(e, t), e = e.sibling;
		else i0(e);
	}
	function o0(e) {
		if (C1 !== null && C1.size !== 0) {
			var t = C1;
			if (e.subtreeFlags & 18874368) for (e = e.child; e !== null;) {
				if (e.tag !== 22 || e.memoizedState === null) {
					if (e.tag === 30 && e.flags & 18874368) {
						var n = e.memoizedProps, r = n.name;
						if (r != null && r !== "auto") {
							var i = t.get(r);
							if (i !== void 0) {
								var a = oc(n.default, n.share);
								if (a !== "none" && (t0(e, r, a, null, !1) ? (a = e.stateNode, i.paired = a, a.paired = i, _2(e, n.onShare)) : r0(e.child, !1)), t.delete(r), t.size === 0) break;
							}
						}
					}
					o0(e);
				}
				e = e.sibling;
			}
		}
	}
	function s0(e) {
		if (e.tag === 30) {
			var t = e.memoizedProps, n = ic(t, e.stateNode), r = C1 === null ? void 0 : C1.get(n), i = oc(t.default, r === void 0 ? t.exit : t.share);
			i !== "none" && (t0(e, n, i, null, !1) ? r === void 0 ? _2(e, t.onExit) : (i = e.stateNode, r.paired = i, i.paired = r, C1.delete(n), _2(e, t.onShare)) : r0(e.child, !1)), C1 !== null && o0(e);
		} else if (e.subtreeFlags & 33554432) for (e = e.child; e !== null;) s0(e), e = e.sibling;
		else C1 !== null && o0(e);
	}
	function c0(e) {
		for (e = e.child; e !== null;) {
			if (e.tag === 30) {
				var t = e.memoizedProps, n = ic(t, e.stateNode);
				t = oc(t.default, t.update), e.flags &= -5, t !== "none" && t0(e, n, t, e.memoizedState = [], !1);
			} else e.subtreeFlags & 33554432 && c0(e);
			e = e.sibling;
		}
	}
	function l0(e) {
		if (e.subtreeFlags & 18874368) for (e = e.child; e !== null;) {
			if (e.tag !== 22 || e.memoizedState === null) {
				if (e.tag === 30 && e.flags & 18874368) {
					var t = e.stateNode;
					t.paired !== null && (t.paired = null, r0(e.child, !1));
				}
				l0(e);
			}
			e = e.sibling;
		}
	}
	function u0(e) {
		if (e.tag === 30) e.stateNode.paired = null, r0(e.child, !1), l0(e);
		else if (e.subtreeFlags & 33554432) for (e = e.child; e !== null;) u0(e), e = e.sibling;
		else l0(e);
	}
	function d0(e) {
		for (e = e.child; e !== null;) e.tag === 30 ? r0(e.child, !1) : e.subtreeFlags & 33554432 && d0(e), e = e.sibling;
	}
	function f0(e, t, n, r, i, a, o) {
		for (var s = !1; t !== null;) {
			if (t.tag === 5) {
				var c = t.stateNode;
				if (a !== null && e0 < a.length) {
					var l = a[e0], u = ob(c);
					(l.view || u.view) && (s = !0);
					var d;
					if (d = !(e.flags & 4)) {
						if (u.clip) d = !0;
						else {
							d = l.rect;
							var f = u.rect;
							d = d.y !== f.y || d.x !== f.x || d.height !== f.height || d.width !== f.width;
						}
					}
					d && (e.flags |= 4), u.abs ? u = !l.abs : (l = l.rect, u = u.rect, u = l.height !== u.height || l.width !== u.width), u && (e.flags |= 32);
				} else e.flags |= 32;
				e.flags & 4 && rb(c, e0 === 0 ? n : n + "_" + e0, i), s && e.flags & 4 || (T1 === null && (T1 = []), T1.push(c, e0 === 0 ? r : r + "_" + e0, t.memoizedProps)), e0++;
			} else (t.tag !== 22 || t.memoizedState === null) && (t.tag === 30 && o ? e.flags |= t.flags & 32 : f0(e, t.child, n, r, i, a, o) && (s = !0));
			t = t.sibling;
		}
		return s;
	}
	function p0(e, t) {
		for (e = e.child; e !== null;) {
			if (e.tag === 30) {
				var n = e.memoizedProps, r = e.stateNode, i = ic(n, r), a = oc(n.default, n.update);
				if (t) {
					r = r.clones;
					var o = r === null ? null : r.map(sb);
				} else o = e.memoizedState, e.memoizedState = null;
				r = e;
				var s = e.child;
				e0 = 0, i = f0(r, s, i, i, a, o, !1), e.flags & 4 && i && (t || _2(e, n.onUpdate));
			} else e.subtreeFlags & 33554432 && p0(e, t);
			e = e.sibling;
		}
	}
	var m0 = !1, Y = !1, h0 = !1, g0 = !1, _0 = typeof WeakSet == "function" ? WeakSet : Set, v0 = null, y0 = !1, b0 = !1, x0 = !1, S0 = !1;
	function C0(e, t, n) {
		if (e = e.containerInfo, p6 = r5, e = ss(e), cs(e)) {
			if ("selectionStart" in e) var r = {
				start: e.selectionStart,
				end: e.selectionEnd
			};
			else e: {
				r = (r = e.ownerDocument) && r.defaultView || window;
				var i = r.getSelection && r.getSelection();
				if (i && i.rangeCount !== 0) {
					r = i.anchorNode;
					var a = i.anchorOffset, o = i.focusNode;
					i = i.focusOffset;
					try {
						r.nodeType, o.nodeType;
					} catch {
						r = null;
						break e;
					}
					var s = 0, c = -1, l = -1, u = 0, d = 0, f = e, p = null;
					t: for (;;) {
						for (var m; f !== r || a !== 0 && f.nodeType !== 3 || (c = s + a), f !== o || i !== 0 && f.nodeType !== 3 || (l = s + i), f.nodeType === 3 && (s += f.nodeValue.length), (m = f.firstChild) !== null;) p = f, f = m;
						for (;;) {
							if (f === e) break t;
							if (p === r && ++u === a && (c = s), p === o && ++d === i && (l = s), (m = f.nextSibling) !== null) break;
							f = p, p = f.parentNode;
						}
						f = m;
					}
					r = c === -1 || l === -1 ? null : {
						start: c,
						end: l
					};
				} else r = null;
			}
			r ||= {
				start: 0,
				end: 0
			};
		} else r = null;
		for (m6 = {
			focusedElem: e,
			selectionRange: r
		}, r5 = !1, n = (n & 335544064) === n, v0 = t, t = n ? 9270 : 1024; v0 !== null;) {
			if (e = v0, n && (r = e.deletions) !== null) for (a = 0; a < r.length; a++) n && s0(r[a]);
			if (e.alternate === null && e.flags & 2) n && w1(e), w0(n);
			else {
				if (e.tag === 22) {
					if (r = e.alternate, e.memoizedState !== null) {
						r !== null && r.memoizedState === null && n && s0(r), w0(n);
						continue;
					}
					if (r !== null && r.memoizedState !== null) {
						n && w1(e), w0(n);
						continue;
					}
				}
				r = e.child, (e.subtreeFlags & t) !== 0 && r !== null ? (r.return = e, v0 = r) : (n && c0(e), w0(n));
			}
		}
		C1 = null;
	}
	function w0(e) {
		for (; v0 !== null;) {
			var t = v0, n = e, r = t.alternate, a = t.flags;
			switch (t.tag) {
				case 0:
				case 11:
				case 15: break;
				case 1:
					if (a & 1024 && r !== null) {
						n = void 0, a = r.memoizedProps, r = r.memoizedState;
						var o = t.stateNode;
						try {
							var s = og(t.type, a);
							n = o.getSnapshotBeforeUpdate(s, r), o.__reactInternalSnapshotBeforeUpdate = n;
						} catch (e) {
							S4(t, t.return, e);
						}
					}
					break;
				case 3:
					if (a & 1024) {
						if (r = t.stateNode.containerInfo, (n = r.nodeType) === 9) i8(r);
						else if (n === 1) switch (r.nodeName) {
							case "HEAD":
							case "HTML":
							case "BODY":
								i8(r);
								break;
							default: r.textContent = "";
						}
					}
					break;
				case 5:
				case 26:
				case 27:
				case 6:
				case 4:
				case 17: break;
				case 30:
					n && r !== null && (n = ic(r.memoizedProps, r.stateNode), a = t.memoizedProps, (a = oc(a.default, a.update)) !== "none" && t0(r, n, a, r.memoizedState = [], !0));
					break;
				default: if (a & 1024) throw Error(i(163));
			}
			if ((r = t.sibling) !== null) {
				r.return = t.return, v0 = r;
				break;
			}
			v0 = t.return;
		}
	}
	function T0(e, t, n) {
		var r = n.flags;
		switch (n.tag) {
			case 0:
			case 11:
			case 15:
				_v(e, n), r & 4 && i1(5, n);
				break;
			case 1:
				if (_v(e, n), r & 4) {
					if (e = n.stateNode, t === null) try {
						e.componentDidMount();
					} catch (e) {
						S4(n, n.return, e);
					}
					else {
						var i = og(n.type, t.memoizedProps);
						t = t.memoizedState;
						try {
							e.componentDidUpdate(i, t, e.__reactInternalSnapshotBeforeUpdate);
						} catch (e) {
							S4(n, n.return, e);
						}
					}
				}
				r & 64 && o1(n), r & 512 && c1(n, n.return);
				break;
			case 3:
				if (_v(e, n), r & 64 && (e = n.updateQueue) !== null) {
					if (t = null, n.child !== null) switch (n.child.tag) {
						case 27:
						case 5:
						case 1: t = n.child.stateNode;
					}
					try {
						lf(e, t);
					} catch (e) {
						S4(n, n.return, e);
					}
				}
				break;
			case 27: t === null && r & 4 && x1(n);
			case 26:
			case 5:
				_v(e, n), t === null && r & 4 && h1(n), r & 512 && c1(n, n.return);
				break;
			case 12:
				_v(e, n);
				break;
			case 31:
				_v(e, n), r & 4 && sv(e, n);
				break;
			case 13:
				_v(e, n), r & 4 && cv(e, n), r & 64 && (e = n.memoizedState) !== null && (e = e.dehydrated) !== null && (n = E4.bind(null, n), u8(e, n));
				break;
			case 22:
				if (!(r = n.memoizedState !== null || m0)) {
					var a = t !== null && t.memoizedState !== null || Y;
					t = m0, i = Y, m0 = r, (Y = a) && !i ? (r = 2, n.subtreeFlags & 8772 && (r |= 1), yv(e, n, r)) : _v(e, n), m0 = t, Y = i;
				}
				break;
			case 30:
				_v(e, n), r & 512 && c1(n, n.return);
				break;
			case 7: r & 512 && c1(n, n.return);
			default: _v(e, n);
		}
	}
	function E0(e, t) {
		for (e = e.child; e !== null;) ev(e, t), e = e.sibling;
	}
	function ev(e, t) {
		switch (e.tag) {
			case 5:
			case 26:
				try {
					var n = e.stateNode;
					if (t) {
						var r = n.style;
						typeof r.setProperty == "function" ? r.setProperty("display", "none", "important") : r.display = "none";
					} else {
						var i = e.stateNode, a = e.memoizedProps.style, o = a != null && a.hasOwnProperty("display") ? a.display : null;
						i.style.display = o == null || typeof o == "boolean" ? "" : ("" + o).trim();
					}
				} catch (t) {
					S4(e, e.return, t);
				}
				tv(e, t);
				break;
			case 6:
				try {
					e.stateNode.nodeValue = t ? "" : e.memoizedProps, W = !0;
				} catch (t) {
					S4(e, e.return, t);
				}
				break;
			case 18:
				try {
					var s = e.stateNode;
					t ? nb(s, !0) : nb(e.stateNode, !1);
				} catch (t) {
					S4(e, e.return, t);
				}
				break;
			case 22:
			case 23:
				e.memoizedState === null && E0(e, t);
				break;
			default: E0(e, t);
		}
	}
	function tv(e, t) {
		if (e.subtreeFlags & 67108864) for (e = e.child; e !== null;) {
			e: {
				var n = e, r = t;
				switch (n.tag) {
					case 4:
						ev(n, r);
						break e;
					case 22:
						n.memoizedState === null && tv(n, r);
						break e;
					default: tv(n, r);
				}
			}
			e = e.sibling;
		}
	}
	function nv(e) {
		var t = e.alternate;
		t !== null && (e.alternate = null, nv(t)), e.child = null, e.deletions = null, e.sibling = null, e.tag === 5 && (t = e.stateNode) !== null && wn(t), e.stateNode = null, e.return = null, e.dependencies = null, e.memoizedProps = null, e.memoizedState = null, e.pendingProps = null, e.stateNode = null, e.updateQueue = null;
	}
	var rv = null, iv = !1;
	function av(e, t, n) {
		for (n = n.child; n !== null;) ov(e, t, n), n = n.sibling;
	}
	function ov(e, t, n) {
		if (_t && typeof _t.onCommitFiberUnmount == "function") try {
			_t.onCommitFiberUnmount(gt, n);
		} catch {}
		switch (n.tag) {
			case 26:
				Y || l1(n, t), av(e, t, n), n.memoizedState ? n.memoizedState.count-- : n.stateNode && !Y && (n = n.stateNode).parentNode.removeChild(n);
				break;
			case 27:
				Y || l1(n, t), f1(n);
				var r = rv, i = iv;
				eb(n.type) && (rv = n.stateNode, iv = !1), av(e, t, n), g8(n.stateNode, n.type, n.memoizedProps), rv = r, iv = i;
				break;
			case 5: Y || l1(n, t), f1(n);
			case 6:
				if (n.tag === 6 && f1(n), r = rv, i = iv, rv = null, av(e, t, n), rv = r, iv = i, rv !== null) {
					if (iv) try {
						(rv.nodeType === 9 ? rv.body : rv.nodeName === "HTML" ? rv.ownerDocument.body : rv).removeChild(n.stateNode), W = !0;
					} catch (e) {
						S4(n, t, e);
					}
					else try {
						rv.removeChild(n.stateNode), W = !0;
					} catch (e) {
						S4(n, t, e);
					}
				}
				break;
			case 18:
				rv !== null && (iv ? (e = rv, tb(e.nodeType === 9 ? e.body : e.nodeName === "HTML" ? e.ownerDocument.body : e, n.stateNode), t7(e)) : tb(rv, n.stateNode));
				break;
			case 4:
				r = rv, i = iv, rv = n.stateNode.containerInfo, iv = !0, av(e, t, n), rv = r, iv = i;
				break;
			case 0:
			case 11:
			case 14:
			case 15:
				a1(2, n, t), Y || a1(4, n, t), av(e, t, n);
				break;
			case 1:
				Y || (l1(n, t), typeof (r = n.stateNode).componentWillUnmount == "function" && s1(n, t, r)), av(e, t, n);
				break;
			case 21:
				av(e, t, n);
				break;
			case 22:
				Y = (r = Y) || n.memoizedState !== null, av(e, t, n), Y = r;
				break;
			case 30:
				l1(n, t), av(e, t, n);
				break;
			case 7:
				Y || l1(n, t), av(e, t, n);
				break;
			default: av(e, t, n);
		}
	}
	function sv(e, t) {
		if (t.memoizedState === null && (e = t.alternate) !== null && (e = e.memoizedState) !== null) {
			e = e.dehydrated;
			try {
				t7(e);
			} catch (e) {
				S4(t, t.return, e);
			}
		}
	}
	function cv(e, t) {
		if (t.memoizedState === null && (e = t.alternate) !== null && (e = e.memoizedState) !== null && (e = e.dehydrated) !== null) try {
			t7(e);
		} catch (e) {
			S4(t, t.return, e);
		}
	}
	function lv(e, t) {
		var n = function(e) {
			switch (e.tag) {
				case 31:
				case 13:
				case 19:
					var t = e.stateNode;
					return t === null && (t = e.stateNode = new _0()), t;
				case 22: return e = e.stateNode, (t = e._retryCache) === null && (t = e._retryCache = new _0()), t;
				default: throw Error(i(435, e.tag));
			}
		}(e);
		t.forEach(function(t) {
			if (!n.has(t)) {
				n.add(t);
				var r = e3.bind(null, e, t);
				t.then(r, r);
			}
		});
	}
	function uv(e, t, n) {
		var r = t.deletions;
		if (r !== null) for (var a = 0; a < r.length; a++) {
			var o = r[a], s = e, c = t, l = c;
			e: for (; l !== null;) {
				switch (l.tag) {
					case 27:
						if (eb(l.type)) {
							rv = l.stateNode, iv = !1;
							break e;
						}
						break;
					case 5:
						rv = l.stateNode, iv = !1;
						break e;
					case 3:
					case 4:
						rv = l.stateNode.containerInfo, iv = !0;
						break e;
				}
				l = l.return;
			}
			if (rv === null) throw Error(i(160));
			ov(s, c, o), rv = null, iv = !1, (s = o.alternate) !== null && (s.return = null), o.return = null;
		}
		if (t.subtreeFlags & 13886) for (t = t.child; t !== null;) fv(t, e, n), t = t.sibling;
	}
	var dv = null;
	function fv(e, t, n) {
		var r = e.alternate, a = e.flags;
		switch (e.tag) {
			case 0:
			case 11:
			case 14:
			case 15:
				if (a & 4 && (r = e.updateQueue, (r = r === null ? null : r.events) !== null)) for (var o = 0; o < r.length; o++) {
					var s = r[o];
					s.ref.impl = s.nextImpl;
				}
				uv(t, e, n), pv(e), a & 4 && (a1(3, e, e.return), i1(3, e), a1(5, e, e.return));
				break;
			case 1:
				uv(t, e, n), pv(e), a & 512 && (Y || r === null || l1(r, r.return)), a & 64 && m0 && (e = e.updateQueue) !== null && (t = e.callbacks) !== null && (n = e.shared.hiddenCallbacks, e.shared.hiddenCallbacks = n === null ? t : n.concat(t));
				break;
			case 26:
				if (o = dv, uv(t, e, n), pv(e), a & 512 && (Y || r === null || l1(r, r.return)), a & 4) {
					if (a = r === null ? null : r.memoizedState, n = e.memoizedState, r === null) {
						if (n === null) {
							if (e.stateNode === null) {
								if (m0) e.stateNode = v6(e.type, e.memoizedProps, t.containerInfo, e);
								else {
									e: {
										t = e.type, n = e.memoizedProps, a = o.ownerDocument || o;
										t: switch (t) {
											case "title":
												(!(r = a.getElementsByTagName("title")[0]) || r[Sn] || r[hn] || r.namespaceURI === "http://www.w3.org/2000/svg" || r.hasAttribute("itemprop")) && (r = a.createElement(t), a.head.insertBefore(r, a.querySelector("head > title"))), l6(r, t, n), r[hn] = e, nr(r), t = r;
												break e;
											case "link":
												if (o = lx("link", "href", a).get(t + (n.href || ""))) {
													for (s = 0; s < o.length; s++) if ((r = o[s]).getAttribute("href") === (n.href == null || n.href === "" ? null : n.href) && r.getAttribute("rel") === (n.rel == null ? null : n.rel) && r.getAttribute("title") === (n.title == null ? null : n.title) && r.getAttribute("crossorigin") === (n.crossOrigin == null ? null : n.crossOrigin)) {
														o.splice(s, 1);
														break t;
													}
												}
												r = a.createElement(t), l6(r, t, n), a.head.appendChild(r);
												break;
											case "meta":
												if (o = lx("meta", "content", a).get(t + (n.content || ""))) {
													for (s = 0; s < o.length; s++) if ((r = o[s]).getAttribute("content") === (n.content == null ? null : "" + n.content) && r.getAttribute("name") === (n.name == null ? null : n.name) && r.getAttribute("property") === (n.property == null ? null : n.property) && r.getAttribute("http-equiv") === (n.httpEquiv == null ? null : n.httpEquiv) && r.getAttribute("charset") === (n.charSet == null ? null : n.charSet)) {
														o.splice(s, 1);
														break t;
													}
												}
												r = a.createElement(t), l6(r, t, n), a.head.appendChild(r);
												break;
											default: throw Error(i(468, t));
										}
										r[hn] = e, nr(r), t = r;
									}
									e.stateNode = t;
								}
							} else m0 || ux(o, e.type, e.stateNode);
						} else e.stateNode = ix(o, n, e.memoizedProps);
					} else a === n ? n === null && e.stateNode !== null && g1(e, e.memoizedProps, r.memoizedProps) : (a === null ? (t = r.stateNode) === null || Y || t.parentNode.removeChild(t) : a.count--, n === null ? m0 || ux(o, e.type, e.stateNode) : ix(o, n, e.memoizedProps));
				}
				break;
			case 27:
				uv(t, e, n), pv(e), a & 512 && (Y || r === null || l1(r, r.return)), r !== null && a & 4 && g1(e, e.memoizedProps, r.memoizedProps);
				break;
			case 5:
				if (o = h0, h0 = !1, uv(t, e, n), h0 = o, pv(e), a & 512 && (Y || r === null || l1(r, r.return)), e.flags & 32) {
					t = e.stateNode;
					try {
						Er(t, ""), W = !0;
					} catch (t) {
						S4(e, e.return, t);
					}
				}
				a & 4 && e.stateNode != null && (t = e.memoizedProps, g1(e, t, r === null ? t : r.memoizedProps)), a & 1024 && (g0 = !0);
				break;
			case 6:
				if (uv(t, e, n), pv(e), a & 4) {
					if (e.stateNode === null) throw Error(i(162));
					t = e.memoizedProps, n = e.stateNode;
					try {
						n.nodeValue = t, W = !0;
					} catch (t) {
						S4(e, e.return, t);
					}
				}
				break;
			case 3:
				if (W = !1, cx = null, o = dv, dv = b8(t.containerInfo), uv(t, e, n), dv = o, pv(e), a & 4 && r !== null && r.memoizedState.isDehydrated) try {
					t7(t.containerInfo);
				} catch (t) {
					S4(e, e.return, t);
				}
				g0 && (g0 = !1, mv(e)), W = !1;
				break;
			case 4:
				a = h0, h0 = m0, r = ur(), o = dv, dv = b8(e.stateNode.containerInfo), uv(t, e, n), pv(e), dv = o, W && b0 && (x0 = !0), W = r, h0 = a;
				break;
			case 12:
				uv(t, e, n), pv(e);
				break;
			case 31:
				uv(t, e, n), pv(e), a & 4 && (t = e.updateQueue) !== null && (e.updateQueue = null, lv(e, t));
				break;
			case 13:
				uv(t, e, n), pv(e), e.child.flags & 8192 && e.memoizedState !== null != (r !== null && r.memoizedState !== null) && (Ty = st()), a & 4 && (t = e.updateQueue) !== null && (e.updateQueue = null, lv(e, t));
				break;
			case 22:
				o = e.memoizedState !== null, s = r !== null && r.memoizedState !== null;
				var c = m0, l = Y, u = h0;
				m0 = c || o, h0 = u || o, Y = l || s, uv(t, e, n), Y = l, h0 = u, m0 = c, pv(e), a & 8192 && (t = e.stateNode, t._visibility = o ? t._visibility & -2 : t._visibility | 1, !o || r === null || s || m0 || Y || (t = s || Y, n = m0, r = Y, m0 = o || m0, Y = t, vv(e, 2), m0 = n, Y = r), !o && h0 || E0(e, o)), a & 4 && (t = e.updateQueue) !== null && (n = t.retryQueue) !== null && (t.retryQueue = null, lv(e, n));
				break;
			case 19:
				uv(t, e, n), pv(e), a & 4 && (t = e.updateQueue) !== null && (e.updateQueue = null, lv(e, t));
				break;
			case 30:
				a & 512 && (Y || r === null || l1(r, r.return)), a = ur(), o = b0, s = (n & 335544064) === n, c = e.memoizedProps, b0 = s && oc(c.default, c.update) !== "none", uv(t, e, n), pv(e), s && r !== null && W && (e.flags |= 4), b0 = o, W = a;
				break;
			case 21: break;
			case 7: a & 512 && (Y || r === null || l1(r, r.return)), r && r.stateNode !== null && (r.stateNode._fragmentFiber = e);
			default: uv(t, e, n), pv(e);
		}
	}
	function pv(e) {
		var t = e.flags;
		if (t & 2) {
			try {
				for (var n, r = e.return; r !== null;) {
					if (_1(r)) {
						n = r;
						break;
					}
					r = r.return;
				}
				r = null;
				for (var a = e.return; a !== null;) {
					if (m1(a)) {
						var o = a.stateNode;
						r === null ? r = [o] : r.push(o);
					}
					if (p1(a)) break;
					a = a.return;
				}
				var s = r;
				if (n == null) throw Error(i(160));
				switch (n.tag) {
					case 27:
						var c = n.stateNode;
						b1(e, v1(e), c, s);
						break;
					case 5:
						var l = n.stateNode;
						n.flags & 32 && (Er(l, ""), n.flags &= -33), b1(e, v1(e), l, s);
						break;
					case 3:
					case 4:
						var u = n.stateNode.containerInfo;
						y1(e, v1(e), u, s);
						break;
					default: throw Error(i(161));
				}
			} catch (t) {
				S4(e, e.return, t);
			}
			e.flags &= -3;
		}
		t & 4096 && (e.flags &= -4097);
	}
	function mv(e) {
		if (e.subtreeFlags & 1024) for (e = e.child; e !== null;) {
			var t = e;
			mv(t), t.tag === 5 && t.flags & 1024 && (t = t.stateNode, r5 = !0, t.reset(), r5 = !1), e = e.sibling;
		}
	}
	function hv(e, t) {
		if (t.subtreeFlags & 9270) for (t = t.child; t !== null;) gv(t, e), t = t.sibling;
		else p0(t, !1);
	}
	function gv(e, t) {
		var n = e.alternate;
		if (n === null) a0(e, !1);
		else switch (e.tag) {
			case 3:
				if (S0 = y0 = !1, E1(), hv(t, e), !y0 && !x0) {
					if ((e = T1) !== null) for (var r = 0; r < e.length; r += 3) {
						n = e[r];
						var i = e[r + 1];
						ib(n, e[r + 2]), (n = n.ownerDocument.documentElement) !== null && n.animate({
							opacity: [0, 0],
							pointerEvents: ["none", "none"]
						}, {
							duration: 0,
							fill: "forwards",
							pseudoElement: "::view-transition-group(" + i + ")"
						});
					}
					e = t.containerInfo, (e = e.nodeType === 9 ? e.documentElement : e.ownerDocument.documentElement) !== null && e.style.viewTransitionName === "" && (e.style.viewTransitionName = "none", e.animate({
						opacity: [0, 0],
						pointerEvents: ["none", "none"]
					}, {
						duration: 0,
						fill: "forwards",
						pseudoElement: "::view-transition-group(root)"
					}), e.animate({
						width: [0, 0],
						height: [0, 0]
					}, {
						duration: 0,
						fill: "forwards",
						pseudoElement: "::view-transition"
					})), S0 = !0;
				}
				T1 = null;
				break;
			case 5:
				hv(t, e);
				break;
			case 4:
				r = y0, y0 = !1, hv(t, e), y0 && (x0 = !0), y0 = r;
				break;
			case 22:
				e.memoizedState === null && (n.memoizedState === null ? hv(t, e) : a0(e, !1));
				break;
			case 30:
				r = y0, i = E1(), y0 = !1, hv(t, e), y0 && (e.flags |= 4);
				var a = e.memoizedProps, o = e.stateNode;
				t = ic(a, o), o = ic(n.memoizedProps, o);
				var s = oc(a.default, a.update);
				s === "none" ? t = !1 : (a = n.memoizedState, n.memoizedState = null, n = e.child, e0 = 0, t = f0(e, n, t, o, s, a, !0), e0 !== (a === null ? 0 : a.length) && (e.flags |= 32)), e.flags & 4 && t ? (_2(e, e.memoizedProps.onUpdate), T1 = i) : i !== null && (i.push.apply(i, T1), T1 = i), y0 = e.flags & 32 ? !0 : r;
				break;
			default: hv(t, e);
		}
	}
	function _v(e, t) {
		if (t.subtreeFlags & 8772) for (t = t.child; t !== null;) T0(e, t.alternate, t), t = t.sibling;
	}
	function vv(e, t) {
		for (e = e.child; e !== null;) {
			var n = e, r = t;
			switch (n.tag) {
				case 0:
				case 11:
				case 14:
				case 15:
					a1(4, n, n.return), vv(n, r);
					break;
				case 1:
					l1(n, n.return);
					var i = n.stateNode;
					typeof i.componentWillUnmount == "function" && s1(n, n.return, i), vv(n, r);
					break;
				case 27: r & 2 && g8(n.stateNode, n.type, n.memoizedProps);
				case 5:
					l1(n, n.return), n.tag !== 5 && n.tag !== 27 || f1(n), vv(n, r);
					break;
				case 6:
					f1(n);
					break;
				case 26:
					l1(n, n.return), i = n.stateNode, n.memoizedState !== null || i === null || Y || i.parentNode.removeChild(i), vv(n, r);
					break;
				case 22:
					n.memoizedState === null && vv(n, r);
					break;
				case 30:
					l1(n, n.return), vv(n, r);
					break;
				case 7: l1(n, n.return);
				default: vv(n, r);
			}
			e = e.sibling;
		}
	}
	function yv(e, t, n) {
		for (n = t.subtreeFlags & 8772 ? n : n & -2, t = t.child; t !== null;) {
			var r = t.alternate, i = e, a = t, o = a.flags, s = !!(n & 1);
			switch (a.tag) {
				case 0:
				case 11:
				case 15:
					yv(i, a, n), i1(4, a);
					break;
				case 1:
					if (yv(i, a, n), r = a, typeof (i = r.stateNode).componentDidMount == "function") try {
						i.componentDidMount();
					} catch (e) {
						S4(r, r.return, e);
					}
					if (r = a, (i = r.updateQueue) !== null) {
						var c = r.stateNode;
						try {
							var l = i.shared.hiddenCallbacks;
							if (l !== null) for (i.shared.hiddenCallbacks = null, i = 0; i < l.length; i++) cf(l[i], c);
						} catch (e) {
							S4(r, r.return, e);
						}
					}
					s && o & 64 && o1(a), c1(a, a.return);
					break;
				case 27: n & 2 && x1(a);
				case 5:
					a.tag !== 5 && a.tag !== 27 || d1(a), yv(i, a, n), s && r === null && o & 4 && h1(a), c1(a, a.return);
					break;
				case 6:
					d1(a);
					break;
				case 26:
					c = a.stateNode, a.memoizedState !== null || c === null || m0 || ux(b8(c.ownerDocument), a.type, c), yv(i, a, n), s && r === null && o & 4 && h1(a), c1(a, a.return);
					break;
				case 12:
					yv(i, a, n);
					break;
				case 31:
					yv(i, a, n), s && o & 4 && sv(i, a);
					break;
				case 13:
					yv(i, a, n), s && o & 4 && cv(i, a);
					break;
				case 22:
					a.memoizedState === null && yv(i, a, n), c1(a, a.return);
					break;
				case 30:
					yv(i, a, n), c1(a, a.return);
					break;
				case 7: c1(a, a.return);
				default: yv(i, a, n);
			}
			t = t.sibling;
		}
	}
	function bv(e, t) {
		var n = null;
		e !== null && e.memoizedState !== null && e.memoizedState.cachePool !== null && (n = e.memoizedState.cachePool.pool), e = null, t.memoizedState !== null && t.memoizedState.cachePool !== null && (e = t.memoizedState.cachePool.pool), e !== n && (e != null && e.refCount++, n != null && yu(n));
	}
	function xv(e, t) {
		e = null, t.alternate !== null && (e = t.alternate.memoizedState.cache), (t = t.memoizedState.cache) !== e && (t.refCount++, e != null && yu(e));
	}
	function Sv(e, t, n, r) {
		var i = (n & 335544064) === n;
		if (t.subtreeFlags & (i ? 10262 : 10256)) for (t = t.child; t !== null;) Cv(e, t, n, r), t = t.sibling;
		else i && d0(t);
	}
	function Cv(e, t, n, r) {
		var i = (n & 335544064) === n;
		i && t.alternate === null && t.return !== null && t.return.alternate !== null && u0(t);
		var a = t.flags;
		switch (t.tag) {
			case 0:
			case 11:
			case 15:
				Sv(e, t, n, r), a & 2048 && i1(9, t);
				break;
			case 1:
				Sv(e, t, n, r);
				break;
			case 3:
				Sv(e, t, n, r), i && S0 && (e = e.containerInfo, (e = e.nodeType === 9 ? e.body : e.nodeName === "HTML" ? e.ownerDocument.body : e).style.viewTransitionName === "root" && (e.style.viewTransitionName = ""), (e = e.ownerDocument.documentElement) !== null && e.style.viewTransitionName === "none" && (e.style.viewTransitionName = "")), a & 2048 && (a = null, t.alternate !== null && (a = t.alternate.memoizedState.cache), (t = t.memoizedState.cache) !== a && (t.refCount++, a != null && yu(a)));
				break;
			case 12:
				if (a & 2048) {
					Sv(e, t, n, r), a = t.stateNode;
					try {
						var o = t.memoizedProps, s = o.id, c = o.onPostCommit;
						typeof c == "function" && c(s, t.alternate === null ? "mount" : "update", a.passiveEffectDuration, -0);
					} catch (e) {
						S4(t, t.return, e);
					}
				} else Sv(e, t, n, r);
				break;
			case 31:
			case 13:
				Sv(e, t, n, r);
				break;
			case 23: break;
			case 22:
				o = t.stateNode, s = t.alternate, t.memoizedState === null ? (i && s !== null && s.memoizedState !== null && u0(t), o._visibility & 2 ? Sv(e, t, n, r) : (o._visibility |= 2, wv(e, t, n, r, !!(t.subtreeFlags & 10256)))) : (i && s !== null && s.memoizedState === null && u0(s), o._visibility & 2 ? Sv(e, t, n, r) : Tv(e, t)), a & 2048 && bv(s, t);
				break;
			case 24:
				Sv(e, t, n, r), a & 2048 && xv(t.alternate, t);
				break;
			case 30:
				i && (a = t.alternate) !== null && (r0(a.child, !0), r0(t.child, !0)), Sv(e, t, n, r);
				break;
			default: Sv(e, t, n, r);
		}
	}
	function wv(e, t, n, r, i) {
		for (i &&= !!(t.subtreeFlags & 10256), t = t.child; t !== null;) {
			var a = e, o = t, s = n, c = r, l = o.flags;
			switch (o.tag) {
				case 0:
				case 11:
				case 15:
					wv(a, o, s, c, i), i1(8, o);
					break;
				case 23: break;
				case 22:
					var u = o.stateNode;
					o.memoizedState === null ? (u._visibility |= 2, wv(a, o, s, c, i)) : u._visibility & 2 ? wv(a, o, s, c, i) : Tv(a, o), i && l & 2048 && bv(o.alternate, o);
					break;
				case 24:
					wv(a, o, s, c, i), i && l & 2048 && xv(o.alternate, o);
					break;
				default: wv(a, o, s, c, i);
			}
			t = t.sibling;
		}
	}
	function Tv(e, t) {
		if (t.subtreeFlags & 10256) for (t = t.child; t !== null;) {
			var n = e, r = t, i = r.flags;
			switch (r.tag) {
				case 22:
					Tv(n, r), i & 2048 && bv(r.alternate, r);
					break;
				case 24:
					Tv(n, r), i & 2048 && xv(r.alternate, r);
					break;
				default: Tv(n, r);
			}
			t = t.sibling;
		}
	}
	var Ev = 8192;
	function ey(e, t, n) {
		if (e.subtreeFlags & Ev) for (e = e.child; e !== null;) ty(e, t, n), e = e.sibling;
	}
	function ty(e, t, n) {
		switch (e.tag) {
			case 26:
				ey(e, t, n), e.flags & Ev && (e.memoizedState === null ? (e = e.stateNode, (t & 335544128) === t && mx(n, e)) : hx(n, dv, e.memoizedState, e.memoizedProps));
				break;
			case 5:
				ey(e, t, n), e.flags & Ev && (e = e.stateNode, (t & 335544128) === t && mx(n, e));
				break;
			case 3:
			case 4:
				var r = dv;
				dv = b8(e.stateNode.containerInfo), ey(e, t, n), dv = r;
				break;
			case 22:
				e.memoizedState === null && ((r = e.alternate) !== null && r.memoizedState !== null ? (r = Ev, Ev = 16777216, ey(e, t, n), Ev = r) : ey(e, t, n));
				break;
			case 30:
				if ((e.flags & Ev) !== 0 && (r = e.memoizedProps.name) != null && r !== "auto") {
					var i = e.stateNode;
					i.paired = null, C1 === null && (C1 = /* @__PURE__ */ new Map()), C1.set(r, i);
				}
				ey(e, t, n);
				break;
			default: ey(e, t, n);
		}
	}
	function ny(e) {
		var t = e.alternate;
		if (t !== null && (e = t.child) !== null) {
			t.child = null;
			do
				t = e.sibling, e.sibling = null, e = t;
			while (e !== null);
		}
	}
	function ry(e) {
		var t = e.deletions;
		if (e.flags & 16) {
			if (t !== null) for (var n = 0; n < t.length; n++) {
				var r = t[n];
				v0 = r, oy(r, e);
			}
			ny(e);
		}
		if (e.subtreeFlags & 10256) for (e = e.child; e !== null;) iy(e), e = e.sibling;
	}
	function iy(e) {
		switch (e.tag) {
			case 0:
			case 11:
			case 15:
				ry(e), e.flags & 2048 && a1(9, e, e.return);
				break;
			case 3:
			case 12:
				ry(e);
				break;
			case 22:
				var t = e.stateNode;
				e.memoizedState !== null && t._visibility & 2 && (e.return === null || e.return.tag !== 13) ? (t._visibility &= -3, ay(e)) : ry(e);
				break;
			default: ry(e);
		}
	}
	function ay(e) {
		var t = e.deletions;
		if (e.flags & 16) {
			if (t !== null) for (var n = 0; n < t.length; n++) {
				var r = t[n];
				v0 = r, oy(r, e);
			}
			ny(e);
		}
		for (e = e.child; e !== null;) {
			switch ((t = e).tag) {
				case 0:
				case 11:
				case 15:
					a1(8, t, t.return), ay(t);
					break;
				case 22:
					(n = t.stateNode)._visibility & 2 && (n._visibility &= -3, ay(t));
					break;
				default: ay(t);
			}
			e = e.sibling;
		}
	}
	function oy(e, t) {
		for (; v0 !== null;) {
			var n = v0;
			switch (n.tag) {
				case 0:
				case 11:
				case 15:
					a1(8, n, t);
					break;
				case 23:
				case 22:
					if (n.memoizedState !== null && n.memoizedState.cachePool !== null) {
						var r = n.memoizedState.cachePool.pool;
						r != null && r.refCount++;
					}
					break;
				case 24: yu(n.memoizedState.cache);
			}
			if ((r = n.child) !== null) r.return = n, v0 = r;
			else for (n = e; v0 !== null;) {
				r = v0;
				var i = r.sibling, a = r.return;
				if (nv(r), r === n) {
					v0 = null;
					break;
				}
				if (i !== null) {
					i.return = a, v0 = i;
					break;
				}
				v0 = a;
			}
		}
	}
	var sy = {
		getCacheForType: function(e) {
			var t = du(_u), n = t.data.get(e);
			return n === void 0 && (n = e(), t.data.set(e, n)), n;
		},
		cacheSignal: function() {
			return du(_u).controller.signal;
		}
	}, cy = typeof WeakMap == "function" ? WeakMap : Map, X = 0, ly = null, Z = null, Q = 0, uy = 0, dy = null, fy = !1, py = !1, my = !1, hy = 0, gy = 0, _y = 0, vy = 0, yy = 0, by = 0, xy = 0, Sy = null, Cy = null, wy = !1, Ty = 0, Ey = 0, e2 = 1e400, t2 = null, n2 = null, r2 = 0, i2 = null, a2 = null, o2 = 0, s2 = 0, c2 = null, l2 = null, u2 = null, d2 = null, f2 = null, p2 = 0, m2 = null;
	function h2() {
		return X & 2 && Q !== 0 ? Q & -Q : L.T === null ? fn() : m3();
	}
	function g2() {
		if (by === 0) {
			if (!(Q & 536870912) || K) {
				var e = Ct;
				!((Ct <<= 1) & 3932160) && (Ct = 262144), by = e;
			} else by = 536870912;
		}
		return (e = hf.current) !== null && (e.flags |= 32), by;
	}
	function _2(e, t) {
		if (t != null) {
			var n = e.stateNode, r = n.ref;
			r === null && (r = n.ref = db(ic(e.memoizedProps, n))), d2 === null && (d2 = []), d2.push(t.bind(null, r));
		}
	}
	function v2(e, t, n) {
		(e === ly && (uy === 2 || uy === 9) || e.cancelPendingCommit !== null) && (T2(e, 0), S2(e, Q, by, !1)), on(e, n), X & 2 && e === ly || (e === ly && (!(X & 2) && (vy |= n), gy === 4 && S2(e, Q, by, !1)), s3(e));
	}
	function y2(e, t, n) {
		if (X & 6) throw Error(i(327));
		var r = !n && !(t & 127) && (t & e.expiredLanes) === 0 || en(e, t), a = r ? function(e, t) {
			var n = X;
			X |= 2;
			var r = t4(), a = n4();
			ly !== e || Q !== t ? (t2 = null, e2 = st() + 500, T2(e, t)) : py = en(e, t);
			e: do
				try {
					if (uy !== 0 && Z !== null) {
						t = Z;
						var o = dy;
						t: switch (uy) {
							case 1:
								uy = 0, dy = null, l4(e, t, o, 1);
								break;
							case 2:
							case 9:
								if (ud(o)) {
									uy = 0, dy = null, c4(t);
									break;
								}
								t = function() {
									uy !== 2 && uy !== 9 || ly !== e || (uy = 7), s3(e);
								}, o.then(t, t);
								break e;
							case 3:
								uy = 7;
								break e;
							case 4:
								uy = 5;
								break e;
							case 7:
								ud(o) ? (uy = 0, dy = null, c4(t)) : (uy = 0, dy = null, l4(e, t, o, 7));
								break;
							case 5:
								var s = null;
								switch (Z.tag) {
									case 26: s = Z.memoizedState;
									case 5:
									case 27:
										var c = Z;
										if (s ? fx(s) : c.stateNode.complete) {
											uy = 0, dy = null;
											var l = c.sibling;
											if (l !== null) Z = l;
											else {
												var u = c.return;
												u === null ? Z = null : (Z = u, u4(u));
											}
											break t;
										}
								}
								uy = 0, dy = null, l4(e, t, o, 5);
								break;
							case 6:
								uy = 0, dy = null, l4(e, t, o, 6);
								break;
							case 8:
								w2(), gy = 6;
								break e;
							default: throw Error(i(462));
						}
					}
					o4();
					break;
				} catch (t) {
					E2(e, t);
				}
			while (1);
			return ru = nu = null, L.H = r, L.A = a, X = n, Z === null ? (ly = null, Q = 0, dc(), gy) : 0;
		}(e, t) : i4(e, t, !0), o = r;
		do {
			if (a === 0) {
				py && !r && S2(e, t, 0, !1);
				break;
			}
			if (n = e.current.alternate, o && !x2(n)) a = i4(e, t, !1), o = !1;
			else {
				if (a === 2) {
					if (o = t, e.errorRecoveryDisabledLanes & o) var s = 0;
					else s = e.pendingLanes & -536870913, s = s === 0 ? s & 536870912 ? 536870912 : 0 : s;
					if (s !== 0) {
						t = s;
						e: {
							var c = e;
							a = Sy;
							var l = c.current.memoizedState.isDehydrated;
							if (l && (T2(c, s).flags |= 256), (s = i4(c, s, !1)) !== 2 && s !== 6) {
								if (my && !l) {
									c.errorRecoveryDisabledLanes |= o, vy |= o, a = 4;
									break e;
								}
								o = Cy, Cy = a, o !== null && (Cy === null ? Cy = o : Cy.push.apply(Cy, o));
							}
							a = s;
						}
						if (o = !1, a !== 2) continue;
					}
				}
				if (a === 1) {
					T2(e, 0), S2(e, t, 0, !0);
					break;
				}
				e: {
					switch (r = e, o = a) {
						case 0:
						case 1: throw Error(i(345));
						case 4: if ((t & 4194048) !== t && (t & 62914560) !== t) break;
						case 6:
							S2(r, t, by, !fy);
							break e;
						case 2:
							Cy = null;
							break;
						case 3:
						case 5: break;
						default: throw Error(i(329));
					}
					if ((t & 62914560) === t && (a = Ty + 300 - st(), 10 < a)) {
						if (S2(r, t, by, !fy), Et(r, 0, !0) !== 0) break e;
						o2 = t, r.timeoutHandle = x6(b2.bind(null, r, n, Cy, t2, wy, t, by, vy, xy, fy, o, "Throttled", -0, 0), a);
						break e;
					}
					b2(r, n, Cy, t2, wy, t, by, vy, xy, fy, o, null, -0, 0);
				}
				break;
			}
		} while (1);
		s3(e);
	}
	function b2(e, t, n, r, i, a, o, s, c, l, u, d, f, p) {
		e.timeoutHandle = -1;
		var m = t.subtreeFlags, h = (a & 335544064) === a;
		d = null, (h || m & 8192 || (m & 16785408) == 16785408) && (d = {
			stylesheets: null,
			count: 0,
			imgCount: 0,
			imgBytes: 0,
			suspenseyImages: [],
			waitingForImages: !0,
			waitingForViewTransition: !1,
			unsuspend: si
		}, C1 = null, ty(t, a, d), h && (m = d, h = e.containerInfo, (h = (h.nodeType === 9 ? h : h.ownerDocument).__reactViewTransition) != null && (m.count++, m.waitingForViewTransition = !0, m = vx.bind(m), h.finished.then(m, m))), m = (a & 62914560) === a ? Ty - st() : (a & 4194048) === a ? Ey - st() : 0, (m = function(e, t) {
			return e.stylesheets && e.count === 0 && xx(e, e.stylesheets), 0 < e.count || 0 < e.imgCount ? function(n) {
				var r = setTimeout(function() {
					if (e.stylesheets && xx(e, e.stylesheets), e.unsuspend) {
						var t = e.unsuspend;
						e.unsuspend = null, t();
					}
				}, 6e4 + t);
				0 < e.imgBytes && gx === 0 && (gx = 62500 * function() {
					if (typeof performance.getEntriesByType == "function") {
						for (var e = 0, t = 0, n = performance.getEntriesByType("resource"), r = 0; r < n.length; r++) {
							var i = n[r], a = i.transferSize, o = i.initiatorType, s = i.duration;
							if (a && s && f6(o)) {
								for (o = 0, s = i.responseEnd, r += 1; r < n.length; r++) {
									var c = n[r], l = c.startTime;
									if (l > s) break;
									var u = c.transferSize, d = c.initiatorType;
									u && f6(d) && (c = c.responseEnd, o += u * (c < s ? 1 : (s - l) / (c - l)));
								}
								if (--r, t += 8 * (a + o) / (i.duration / 1e3), e++, 10 < e) break;
							}
						}
						if (0 < e) return t / e / 1e6;
					}
					return navigator.connection && typeof (e = navigator.connection.downlink) == "number" ? e : 5;
				}());
				var i = setTimeout(function() {
					if (e.waitingForImages = !1, e.count === 0 && (e.stylesheets && xx(e, e.stylesheets), e.unsuspend)) {
						var t = e.unsuspend;
						e.unsuspend = null, t();
					}
				}, (e.imgBytes > gx ? 50 : 800) + t);
				return e.unsuspend = n, function() {
					e.unsuspend = null, clearTimeout(r), clearTimeout(i);
				};
			} : null;
		}(d, m)) !== null) ? (o2 = a, e.cancelPendingCommit = m(f4.bind(null, e, t, a, n, r, i, o, s, c, l, u, d, null, f, p)), S2(e, a, o, !l)) : f4(e, t, a, n, r, i, o, s, c, l, u, d);
	}
	function x2(e) {
		for (var t = e;;) {
			var n = t.tag;
			if ((n === 0 || n === 11 || n === 15) && t.flags & 16384 && (n = t.updateQueue) !== null && (n = n.stores) !== null) for (var r = 0; r < n.length; r++) {
				var i = n[r], a = i.getSnapshot;
				i = i.value;
				try {
					if (!ts(a(), i)) return !1;
				} catch {
					return !1;
				}
			}
			if (n = t.child, t.subtreeFlags & 16384 && n !== null) n.return = t, t = n;
			else {
				if (t === e) break;
				for (; t.sibling === null;) {
					if (t.return === null || t.return === e) return !0;
					t = t.return;
				}
				t.sibling.return = t.return, t = t.sibling;
			}
		}
		return !0;
	}
	function S2(e, t, n, r) {
		t = tn(e, t), t &= ~yy, t &= ~vy, e.suspendedLanes |= t, e.pingedLanes &= ~t, r && (e.warmLanes |= t), r = e.expirationTimes;
		for (var i = t; 0 < i;) {
			var a = 31 - yt(i), o = 1 << a;
			r[a] = -1, i &= ~o;
		}
		n !== 0 && sn(e, n, t);
	}
	function C2() {
		return X & 6 ? !0 : (c3(0, !1), !1);
	}
	function w2() {
		if (Z !== null) {
			if (uy === 0) var e = Z.return;
			else e = Z, ru = nu = null, gp(e), gd = null, _d = 0, e = Z;
			for (; e !== null;) r1(e.alternate, e), e = e.return;
			Z = null;
		}
	}
	function T2(e, t) {
		var n = e.timeoutHandle;
		return n !== -1 && (e.timeoutHandle = -1, S6(n)), (n = e.cancelPendingCommit) !== null && (e.cancelPendingCommit = null, n()), o2 = 0, w2(), ly = e, Z = n = xc(e.current, null), Q = t, uy = 0, dy = null, fy = !1, py = en(e, t), my = !1, xy = by = yy = vy = _y = gy = 0, Cy = Sy = null, wy = !1, hy = tn(e, t), dc(), n;
	}
	function E2(e, t) {
		q = null, L.H = Th, t === od || t === cd ? (t = md(), uy = 3) : t === sd ? (t = md(), uy = 4) : uy = t === gg ? 8 : typeof t == "object" && t && typeof t.then == "function" ? 6 : 1, dy = t, Z === null && (gy = 1, ug(e, tl(t, e.current)));
	}
	function e4() {
		var e = hf.current;
		return e === null ? !0 : (Q & 4194048) === Q ? gf === null : (Q & 62914560) === Q || Q & 536870912 ? e === gf : !1;
	}
	function t4() {
		var e = L.H;
		return L.H = Th, e === null ? Th : e;
	}
	function n4() {
		var e = L.A;
		return L.A = sy, e;
	}
	function r4() {
		gy = 4, fy || (Q & 4194048) !== Q && hf.current !== null || (py = !0), !(_y & 0x7ffffff) && !(vy & 0x7ffffff) || ly === null || S2(ly, Q, by, !1);
	}
	function i4(e, t, n) {
		var r = X;
		X |= 2;
		var i = t4(), a = n4();
		(ly !== e || Q !== t) && (t2 = null, T2(e, t)), t = !1;
		var o = gy;
		e: do
			try {
				if (uy !== 0 && Z !== null) {
					var s = Z, c = dy;
					switch (uy) {
						case 8:
							w2(), o = 6;
							break e;
						case 3:
						case 2:
						case 9:
						case 6:
							hf.current === null && (t = !0);
							var l = uy;
							if (uy = 0, dy = null, l4(e, s, c, l), n && py) {
								o = 0;
								break e;
							}
							break;
						default: l = uy, uy = 0, dy = null, l4(e, s, c, l);
					}
				}
				a4(), o = gy;
				break;
			} catch (t) {
				E2(e, t);
			}
		while (1);
		return t && e.shellSuspendCounter++, ru = nu = null, X = r, L.H = i, L.A = a, Z === null && (ly = null, Q = 0, dc()), o;
	}
	function a4() {
		for (; Z !== null;) s4(Z);
	}
	function o4() {
		for (; Z !== null && !H();) s4(Z);
	}
	function s4(e) {
		var t = x_(e.alternate, e, hy);
		e.memoizedProps = e.pendingProps, t === null ? u4(e) : Z = t;
	}
	function c4(e) {
		var t = e, n = t.alternate;
		switch (t.tag) {
			case 15:
			case 0:
				t = r_(n, t, t.pendingProps, t.type, void 0, Q);
				break;
			case 11:
				t = r_(n, t, t.pendingProps, t.type.render, t.ref, Q);
				break;
			case 5:
				gp(t);
				var r = t;
				r === gl && (K ? (Cl(r), r.tag === 5 && r.stateNode != null && (_l = r.stateNode)) : (Cl(r), K = !0));
			default: r1(n, t), t = Z = Sc(t, hy), t = x_(n, t, hy);
		}
		e.memoizedProps = e.pendingProps, t === null ? u4(e) : Z = t;
	}
	function l4(e, t, n, r) {
		ru = nu = null, gp(t), gd = null, _d = 0;
		var i = t.return;
		try {
			if (hg(e, i, t, n, Q)) {
				gy = 1, ug(e, tl(n, e.current)), Z = null;
				return;
			}
		} catch (t) {
			if (i !== null) throw Z = i, t;
			gy = 1, ug(e, tl(n, e.current)), Z = null;
			return;
		}
		t.flags & 32768 ? (K || r === 1 ? e = !0 : py || Q & 536870912 ? e = !1 : (fy = e = !0, (r === 2 || r === 9 || r === 3 || r === 6) && (r = hf.current) !== null && r.tag === 13 && (r.flags |= 16384)), d4(t, e)) : u4(t);
	}
	function u4(e) {
		var t = e;
		do {
			if (t.flags & 32768) {
				d4(t, fy);
				return;
			}
			e = t.return;
			var n = t1(t.alternate, t, hy);
			if (n !== null) {
				Z = n;
				return;
			}
			if ((t = t.sibling) !== null) {
				Z = t;
				return;
			}
			Z = t = e;
		} while (t !== null);
		gy === 0 && (gy = 5);
	}
	function d4(e, t) {
		do {
			var n = n1(e.alternate, e);
			if (n !== null) {
				n.flags &= 32767, Z = n;
				return;
			}
			if ((n = e.return) !== null && (n.flags |= 32768, n.subtreeFlags = 0, n.deletions = null), !t && (e = e.sibling) !== null) {
				Z = e;
				return;
			}
			Z = e = n;
		} while (e !== null);
		gy = 6, Z = null;
	}
	function f4(e, t, n, r, a, o, s, c, l, u, d, f) {
		e.cancelPendingCommit = null;
		do
			y4();
		while (r2 !== 0);
		if (X & 6) throw Error(i(327));
		if (t !== null) {
			if (t === e.current) throw Error(i(177));
			e === ly && (Z = ly = null, Q = 0), a2 = t, i2 = e, o2 = n, c2 = a, l2 = r, function(e, t, n, r, i, a, o) {
				var s = t.lanes | t.childLanes;
				if (s2 = s, s |= uc, function(e, t, n, r, i, a) {
					var o = e.pendingLanes;
					e.pendingLanes = n, e.suspendedLanes = 0, e.pingedLanes = 0, e.warmLanes = 0, e.expiredLanes &= n, e.entangledLanes &= n, e.errorRecoveryDisabledLanes &= n, e.shellSuspendCounter = 0;
					var s = e.entanglements, c = e.expirationTimes, l = e.hiddenUpdates;
					for (n = o & ~n; 0 < n;) {
						var u = 31 - yt(n), d = 1 << u;
						s[u] = 0, c[u] = -1;
						var f = l[u];
						if (f !== null) for (l[u] = null, u = 0; u < f.length; u++) {
							var p = f[u];
							p !== null && (p.lane &= -536870913);
						}
						n &= ~d;
					}
					r !== 0 && sn(e, r, 0), a !== 0 && i === 0 && e.tag !== 0 && (e.suspendedLanes |= a & ~(o & ~t));
				}(e, n, s, r, i, a), d2 = null, (n & 335544064) === n ? (f2 = function(e) {
					var t = e.transitionTypes;
					return e.transitionTypes = null, t;
				}(e), r = 10262) : (f2 = null, r = 10256), (t.subtreeFlags & r) !== 0 || (t.flags & r) !== 0 ? (e.callbackNode = null, e.callbackPriority = 0, function(e, t) {
					return it(e, t);
				}(dt, function() {
					return b4(), null;
				})) : (e.callbackNode = null, e.callbackPriority = 0), S1 = !1, r = !!(t.flags & 13878), t.subtreeFlags & 13878 || r) {
					r = L.T, L.T = null, i = R.p, R.p = 2, a = X, X |= 4;
					try {
						C0(e, t, n);
					} finally {
						X = a, R.p = i, L.T = r;
					}
				}
				r2 = 1, S1 ? u2 = function(e, t, n, r, i, a, o, s, c) {
					var l = t.nodeType === 9 ? t : t.ownerDocument;
					try {
						var u = l.startViewTransition({
							update: function() {
								var t = l.defaultView, n = t.navigation && t.navigation.transition, o = l.fonts.status;
								r();
								var s = [];
								if (o === "loaded" && (cb(l), l.fonts.status === "loading" && s.push(l.fonts.ready)), o = s.length, e !== null) for (var c = e.suspenseyImages, u = 0, d = 0; d < c.length; d++) {
									var f = c[d];
									if (!f.complete) {
										var p = f.getBoundingClientRect();
										if (0 < p.bottom && 0 < p.right && p.top < t.innerHeight && p.left < t.innerWidth) {
											if ((u += px(f)) > gx) {
												s.length = o;
												break;
											}
											f = new Promise(lb.bind(f)), s.push(f);
										}
									}
								}
								if (0 < s.length) return t = Promise.race([Promise.all(s), new Promise(function(e) {
									return setTimeout(e, 500);
								})]).then(i, i), (n ? Promise.allSettled([n.finished, t]) : t).then(a, a);
								if (i(), n) return n.finished.then(a, a);
								a();
							},
							types: n
						});
						l.__reactViewTransition = u;
						var d = [];
						return u.ready.then(function() {
							for (var e = l.documentElement.getAnimations({ subtree: !0 }), t = 0; t < e.length; t++) {
								var n = e[t], r = n.effect, i = r.pseudoElement;
								if (i != null && i.startsWith("::view-transition")) {
									d.push(n), n = r.getKeyframes();
									for (var a = i = void 0, s = !0, c = 0; c < n.length; c++) {
										var u = n[c], f = u.width;
										if (i === void 0) i = f;
										else if (i !== f) {
											s = !1;
											break;
										}
										if (f = u.height, a === void 0) a = f;
										else if (a !== f) {
											s = !1;
											break;
										}
										delete u.width, delete u.height, u.transform === "none" && delete u.transform;
									}
									s && i !== void 0 && a !== void 0 && (r.setKeyframes(n), (s = getComputedStyle(r.target, r.pseudoElement)).width !== i || s.height !== a) && (s = n[0], s.width = i, s.height = a, s = n[n.length - 1], s.width = i, s.height = a, r.setKeyframes(n));
								}
							}
							o();
						}, function(e) {
							l.__reactViewTransition === u && (l.__reactViewTransition = null);
							try {
								if (typeof e == "object" && e) switch (e.name) {
									case "InvalidStateError": (e.message === "View transition was skipped because document visibility state is hidden." || e.message === "Skipping view transition because document visibility state has become hidden." || e.message === "Skipping view transition because viewport size changed." || e.message === "Transition was aborted because of invalid state") && (e = null);
								}
								e !== null && c(e);
							} finally {
								r(), i(), o();
							}
						}), u.finished.finally(function() {
							for (var e = 0; e < d.length; e++) d[e].cancel();
							l.__reactViewTransition === u && (l.__reactViewTransition = null), s();
						}), u;
					} catch {
						return r(), i(), o(), null;
					}
				}(o, e.containerInfo, f2, h4, g4, m4, _4, b4, p4, null, null) : (h4(), g4(), _4());
			}(e, t, n, s, c, l, f);
		}
	}
	function p4(e) {
		r2 !== 0 && (0, i2.onRecoverableError)(e, { componentStack: null });
	}
	function m4() {
		r2 === 3 && (r2 = 0, gv(a2, i2), r2 = 4);
	}
	function h4() {
		if (r2 === 1) {
			r2 = 0;
			var e = i2, t = a2, n = o2, r = !!(t.flags & 13878);
			if (t.subtreeFlags & 13878 || r) {
				r = L.T, L.T = null;
				var i = R.p;
				R.p = 2;
				var a = X;
				X |= 4;
				try {
					b0 = x0 = !1, fv(t, e, n), n = m6;
					var o = ss(e.containerInfo), s = n.focusedElem, c = n.selectionRange;
					if (o !== s && s && s.ownerDocument && os(s.ownerDocument.documentElement, s)) {
						if (c !== null && cs(s)) {
							var l = c.start, u = c.end;
							if (u === void 0 && (u = l), "selectionStart" in s) s.selectionStart = l, s.selectionEnd = Math.min(u, s.value.length);
							else {
								var d = s.ownerDocument || document, f = d && d.defaultView || window;
								if (f.getSelection) {
									var p = f.getSelection(), m = s.textContent.length, h = Math.min(c.start, m), g = c.end === void 0 ? h : Math.min(c.end, m);
									!p.extend && h > g && (o = g, g = h, h = o);
									var _ = as(s, h), v = as(s, g);
									if (_ && v && (p.rangeCount !== 1 || p.anchorNode !== _.node || p.anchorOffset !== _.offset || p.focusNode !== v.node || p.focusOffset !== v.offset)) {
										var y = d.createRange();
										y.setStart(_.node, _.offset), p.removeAllRanges(), h > g ? (p.addRange(y), p.extend(v.node, v.offset)) : (y.setEnd(v.node, v.offset), p.addRange(y));
									}
								}
							}
						}
						for (d = [], p = s; p = p.parentNode;) p.nodeType === 1 && d.push({
							element: p,
							left: p.scrollLeft,
							top: p.scrollTop
						});
						for (typeof s.focus == "function" && s.focus(), s = 0; s < d.length; s++) {
							var b = d[s];
							b.element.scrollLeft = b.left, b.element.scrollTop = b.top;
						}
					}
					r5 = !!p6, m6 = p6 = null;
				} finally {
					X = a, R.p = i, L.T = r;
				}
			}
			e.current = t, r2 = 2;
		}
	}
	function g4() {
		if (r2 === 2) {
			r2 = 0;
			var e = i2, t = a2, n = !!(t.flags & 8772);
			if (t.subtreeFlags & 8772 || n) {
				n = L.T, L.T = null;
				var r = R.p;
				R.p = 2;
				var i = X;
				X |= 4;
				try {
					T0(e, t.alternate, t);
				} finally {
					X = i, R.p = r, L.T = n;
				}
			}
			r2 = 3;
		}
	}
	function _4() {
		if (r2 === 4 || r2 === 3) {
			r2 = 0;
			var e = u2;
			u2 = null, ot();
			var t = i2, n = a2, r = o2, i = l2, a = (r & 335544064) === r ? 10262 : 10256;
			if ((n.subtreeFlags & a) !== 0 || (n.flags & a) !== 0 ? r2 = 5 : (r2 = 0, a2 = i2 = null, v4(t, t.pendingLanes)), (a = t.pendingLanes) === 0 && (n2 = null), dn(r), n = n.stateNode, _t && typeof _t.onCommitFiberRoot == "function") try {
				_t.onCommitFiberRoot(gt, n, void 0, (n.current.flags & 128) == 128);
			} catch {}
			if (i !== null) {
				n = L.T, a = R.p, R.p = 2, L.T = null;
				try {
					for (var o = t.onRecoverableError, s = 0; s < i.length; s++) {
						var c = i[s];
						o(c.value, { componentStack: c.stack });
					}
				} finally {
					L.T = n, R.p = a;
				}
			}
			if (i = d2, o = f2, f2 = null, i !== null && (d2 = null, o === null && (o = []), e !== null)) for (c = 0; c < i.length; c++) (n = (0, i[c])(o)) !== void 0 && e.finished.finally(n);
			o2 & 3 && y4(), s3(t), a = t.pendingLanes, r & 261930 && a & 42 ? t === m2 ? p2++ : (p2 = 0, m2 = t) : (p2 = 0, m2 = null), c3(0, !1);
		}
	}
	function v4(e, t) {
		(e.pooledCacheLanes &= t) === 0 && (t = e.pooledCache) != null && (e.pooledCache = null, yu(t));
	}
	function y4() {
		return u2 !== null && (u2.skipTransition(), u2 = null), h4(), g4(), _4(), b4();
	}
	function b4() {
		if (r2 !== 5) return !1;
		var e = i2, t = s2;
		s2 = 0;
		var n = dn(o2), r = L.T, a = R.p;
		try {
			R.p = 32 > n ? 32 : n, L.T = null, n = c2, c2 = null;
			var o = i2, s = o2;
			if (r2 = 0, a2 = i2 = null, o2 = 0, X & 6) throw Error(i(331));
			var c = X;
			if (X |= 4, iy(o.current), Cv(o, o.current, s, n), X = c, c3(0, !1), _t && typeof _t.onPostCommitFiberRoot == "function") try {
				_t.onPostCommitFiberRoot(gt, o);
			} catch {}
			return !0;
		} finally {
			R.p = a, L.T = r, v4(e, t);
		}
	}
	function x4(e, t, n) {
		t = tl(n, t), t = fg(e.stateNode, t, 2), (e = tf(e, t, 2)) !== null && (on(e, 2), s3(e));
	}
	function S4(e, t, n) {
		if (e.tag === 3) x4(e, e, n);
		else for (; t !== null;) {
			if (t.tag === 3) {
				x4(t, e, n);
				break;
			}
			if (t.tag === 1) {
				var r = t.stateNode;
				if (typeof t.type.getDerivedStateFromError == "function" || typeof r.componentDidCatch == "function" && (n2 === null || !n2.has(r))) {
					e = tl(n, e), n = pg(2), (r = tf(t, n, 2)) !== null && (mg(n, r, t, e), on(r, 2), s3(r));
					break;
				}
			}
			t = t.return;
		}
	}
	function C4(e, t, n) {
		var r = e.pingCache;
		if (r === null) {
			r = e.pingCache = new cy();
			var i = /* @__PURE__ */ new Set();
			r.set(t, i);
		} else (i = r.get(t)) === void 0 && (i = /* @__PURE__ */ new Set(), r.set(t, i));
		i.has(n) || (my = !0, i.add(n), e = w4.bind(null, e, t, n), t.then(e, e));
	}
	function w4(e, t, n) {
		var r = e.pingCache;
		r !== null && r.delete(t), e.pingedLanes |= e.suspendedLanes & n, e.warmLanes &= ~n, ly === e && (Q & n) === n && (gy === 4 || gy === 3 && (Q & 62914560) === Q && 300 > st() - Ty ? X & 2 ? yy |= n : T2(e, 0) : yy |= n, xy === Q && (xy = 0)), s3(e);
	}
	function T4(e, t) {
		t === 0 && (t = rn()), (e = mc(e, t)) !== null && (on(e, t), s3(e));
	}
	function E4(e) {
		var t = e.memoizedState, n = 0;
		t !== null && (n = t.retryLane), T4(e, n);
	}
	function e3(e, t) {
		var n = 0;
		switch (e.tag) {
			case 31:
			case 13:
				var r = e.stateNode, a = e.memoizedState;
				a !== null && (n = a.retryLane);
				break;
			case 19:
				r = e.stateNode;
				break;
			case 22:
				r = e.stateNode._retryCache;
				break;
			default: throw Error(i(314));
		}
		r !== null && r.delete(t), T4(e, n);
	}
	var t3 = null, n3 = null, r3 = !1, i3 = !1, a3 = !1, o3 = 0;
	function s3(e) {
		e !== n3 && e.next === null && (n3 === null ? t3 = n3 = e : n3 = n3.next = e), i3 = !0, r3 || (r3 = !0, T6(function() {
			X & 6 ? it(lt, l3) : u3();
		}));
	}
	function c3(e, t) {
		if (!a3 && i3) {
			a3 = !0;
			do
				for (var n = !1, r = t3; r !== null;) {
					if (!t) {
						if (e !== 0) {
							var i = r.pendingLanes;
							if (i === 0) var a = 0;
							else {
								var o = r.suspendedLanes, s = r.pingedLanes;
								a = (1 << 31 - yt(42 | e) + 1) - 1, a &= i & ~(o & ~s), a = a & 0xc000095 ? a & 0xc000095 | 1 : a ? a | 2 : 0;
							}
							a !== 0 && (n = !0, p3(r, a));
						} else a = Q, !((a = Et(r, r === ly ? a : 0, r.cancelPendingCommit !== null || r.timeoutHandle !== -1)) & 3) || en(r, a) || (n = !0, p3(r, a));
					}
					r = r.next;
				}
			while (n);
			a3 = !1;
		}
	}
	function l3() {
		u3();
	}
	function u3() {
		i3 = r3 = !1;
		var e = 0;
		o3 !== 0 && function() {
			var e = window.event;
			return e && e.type === "popstate" ? e !== b6 && (b6 = e, !0) : (b6 = null, !1);
		}() && (e = o3);
		for (var t = st(), n = null, r = t3; r !== null;) {
			var i = r.next, a = d3(r, t);
			a === 0 ? (r.next = null, n === null ? t3 = i : n.next = i, i === null && (n3 = n)) : (n = r, (e !== 0 || a & 3) && (i3 = !0)), r = i;
		}
		r2 !== 0 && r2 !== 5 || c3(e, !1), o3 !== 0 && (o3 = 0);
	}
	function d3(e, t) {
		for (var n = e.suspendedLanes, r = e.pingedLanes, i = e.expirationTimes, a = e.pendingLanes & -62914561; 0 < a;) {
			var o = 31 - yt(a), s = 1 << o, c = i[o];
			c === -1 ? ((s & n) === 0 || (s & r) !== 0) && (i[o] = nn(s, t)) : c <= t && (e.expiredLanes |= s), a &= ~s;
		}
		if (t = ly, n = Q, n = Et(e, e === t ? n : 0, e.cancelPendingCommit !== null || e.timeoutHandle !== -1), r = e.callbackNode, n === 0 || e === t && (uy === 2 || uy === 9) || e.cancelPendingCommit !== null) return r !== null && r !== null && at(r), e.callbackNode = null, e.callbackPriority = 0;
		if (!(n & 3) || en(e, n)) {
			if ((t = n & -n) === e.callbackPriority) return t;
			switch (r !== null && at(r), dn(n)) {
				case 2:
				case 8:
					n = ut;
					break;
				case 32:
					n = dt;
					break;
				case 268435456:
					n = pt;
					break;
				default: n = dt;
			}
			return r = f3.bind(null, e), n = it(n, r), e.callbackPriority = t, e.callbackNode = n, t;
		}
		return r !== null && r !== null && at(r), e.callbackPriority = 2, e.callbackNode = null, 2;
	}
	function f3(e, t) {
		if (r2 !== 0 && r2 !== 5) return e.callbackNode = null, e.callbackPriority = 0, null;
		var n = e.callbackNode;
		if (y4() && e.callbackNode !== n) return null;
		var r = Q;
		return (r = Et(e, e === ly ? r : 0, e.cancelPendingCommit !== null || e.timeoutHandle !== -1)) === 0 ? null : (y2(e, r, t), d3(e, st()), e.callbackNode != null && e.callbackNode === n ? f3.bind(null, e) : null);
	}
	function p3(e, t) {
		if (y4()) return null;
		y2(e, t, !0);
	}
	function m3() {
		if (o3 === 0) {
			var e = wu;
			e === 0 && (e = St, !((St <<= 1) & 261888) && (St = 256)), o3 = e;
		}
		return o3;
	}
	function h3(e) {
		return e == null || typeof e == "symbol" || typeof e == "boolean" ? null : typeof e == "function" ? e : oi(e);
	}
	for (var g3 = 0; g3 < tc.length; g3++) {
		var _3 = tc[g3];
		nc(_3.toLowerCase(), "on" + (_3[0].toUpperCase() + _3.slice(1)));
	}
	nc(bs, "onAnimationEnd"), nc(xs, "onAnimationIteration"), nc(Ss, "onAnimationStart"), nc("dblclick", "onDoubleClick"), nc("focusin", "onFocus"), nc("focusout", "onBlur"), nc(Cs, "onTransitionRun"), nc(ws, "onTransitionStart"), nc(Ts, "onTransitionCancel"), nc(Es, "onTransitionEnd"), or("onMouseEnter", ["mouseout", "mouseover"]), or("onMouseLeave", ["mouseout", "mouseover"]), or("onPointerEnter", ["pointerout", "pointerover"]), or("onPointerLeave", ["pointerout", "pointerover"]), U("onChange", "change click focusin focusout input keydown keyup selectionchange".split(" ")), U("onSelect", "focusout contextmenu dragend focusin keydown keyup mousedown mouseup selectionchange".split(" ")), U("onBeforeInput", [
		"compositionend",
		"keypress",
		"textInput",
		"paste"
	]), U("onCompositionEnd", "compositionend focusout keydown keypress keyup mousedown".split(" ")), U("onCompositionStart", "compositionstart focusout keydown keypress keyup mousedown".split(" ")), U("onCompositionUpdate", "compositionupdate focusout keydown keypress keyup mousedown".split(" "));
	var v3 = "abort canplay canplaythrough durationchange emptied encrypted ended error loadeddata loadedmetadata loadstart pause play playing progress ratechange resize seeked seeking stalled suspend timeupdate volumechange waiting".split(" "), y3 = new Set("beforetoggle cancel close invalid load scroll scrollend toggle".split(" ").concat(v3));
	function b3(e, t) {
		t = !!(t & 4);
		for (var n = 0; n < e.length; n++) {
			var r = e[n], i = r.event;
			r = r.listeners;
			e: {
				var a = void 0;
				if (t) for (var o = r.length - 1; 0 <= o; o--) {
					var s = r[o], c = s.instance, l = s.currentTarget;
					if (s = s.listener, c !== a && i.isPropagationStopped()) break e;
					a = s, i.currentTarget = l;
					try {
						a(i);
					} catch (e) {
						sc(e);
					}
					i.currentTarget = null, a = c;
				}
				else for (o = 0; o < r.length; o++) {
					if (s = r[o], c = s.instance, l = s.currentTarget, s = s.listener, c !== a && i.isPropagationStopped()) break e;
					a = s, i.currentTarget = l;
					try {
						a(i);
					} catch (e) {
						sc(e);
					}
					i.currentTarget = null, a = c;
				}
			}
		}
	}
	function $(e, t) {
		var n = t[vn];
		n === void 0 && (n = t[vn] = /* @__PURE__ */ new Set());
		var r = e + "__bubble";
		n.has(r) || (w3(t, e, 2, !1), n.add(r));
	}
	function x3(e, t, n) {
		var r = 0;
		t && (r |= 4), w3(n, e, r, t);
	}
	var S3 = "_reactListening" + Math.random().toString(36).slice(2);
	function C3(e) {
		if (!e[S3]) {
			e[S3] = !0, ir.forEach(function(t) {
				t !== "selectionchange" && (y3.has(t) || x3(t, !1, e), x3(t, !0, e));
			});
			var t = e.nodeType === 9 ? e : e.ownerDocument;
			t === null || t[S3] || (t[S3] = !0, x3("selectionchange", !1, t));
		}
	}
	function w3(e, t, n, r) {
		switch (u5(t)) {
			case 2:
				var i = i5;
				break;
			case 8:
				i = a5;
				break;
			default: i = o5;
		}
		n = i.bind(null, t, n, e), i = void 0, !_i || t !== "touchstart" && t !== "touchmove" && t !== "wheel" || (i = !0), r ? i === void 0 ? e.addEventListener(t, n, !0) : e.addEventListener(t, n, {
			capture: !0,
			passive: i
		}) : i === void 0 ? e.addEventListener(t, n, !1) : e.addEventListener(t, n, { passive: i });
	}
	function T3(e, t, n, r, i) {
		var o = r;
		if (!(t & 1) && !(t & 2) && r !== null) e: for (;;) {
			if (r === null) return;
			var s = r.tag;
			if (s === 3 || s === 4) {
				var c = r.stateNode.containerInfo;
				if (c === i) break;
				if (s === 4) for (s = r.return; s !== null;) {
					var l = s.tag;
					if ((l === 3 || l === 4) && s.stateNode.containerInfo === i) return;
					s = s.return;
				}
				for (; c !== null;) {
					if ((s = Tn(c)) === null) return;
					if ((l = s.tag) === 5 || l === 6 || l === 26 || l === 27) {
						r = o = s;
						continue e;
					}
					c = c.parentNode;
				}
			}
			r = r.return;
		}
		mi(function() {
			var r = o, i = li(n), s = [];
			e: {
				var c = ec.get(e);
				if (c !== void 0) {
					var l = ta, u = e;
					switch (e) {
						case "keypress": if (Ci(n) === 0) break e;
						case "keydown":
						case "keyup":
							l = ya;
							break;
						case "focusin":
							u = "focus", l = ua;
							break;
						case "focusout":
							u = "blur", l = ua;
							break;
						case "beforeblur":
						case "afterblur":
							l = ua;
							break;
						case "click": if (n.button === 2) break e;
						case "auxclick":
						case "dblclick":
						case "mousedown":
						case "mousemove":
						case "mouseup":
						case "mouseout":
						case "mouseover":
						case "contextmenu":
							l = ca;
							break;
						case "drag":
						case "dragend":
						case "dragenter":
						case "dragexit":
						case "dragleave":
						case "dragover":
						case "dragstart":
						case "drop":
							l = la;
							break;
						case "touchcancel":
						case "touchend":
						case "touchmove":
						case "touchstart":
							l = Sa;
							break;
						case bs:
						case xs:
						case Ss:
							l = da;
							break;
						case Es:
							l = Ca;
							break;
						case "scroll":
						case "scrollend":
							l = ra;
							break;
						case "wheel":
							l = wa;
							break;
						case "copy":
						case "cut":
						case "paste":
							l = fa;
							break;
						case "gotpointercapture":
						case "lostpointercapture":
						case "pointercancel":
						case "pointerdown":
						case "pointermove":
						case "pointerout":
						case "pointerover":
						case "pointerup":
							l = ba;
							break;
						case "submit":
							l = xa;
							break;
						case "toggle":
						case "beforetoggle": l = Ta;
					}
					var d = !!(t & 4), f = !d && (e === "scroll" || e === "scrollend"), p = d ? c === null ? null : c + "Capture" : c;
					d = [];
					for (var m = r, h; m !== null;) {
						var g = m;
						if (h = g.stateNode, (g = g.tag) !== 5 && g !== 26 && g !== 27 || h === null || p === null || (g = hi(m, p)) != null && d.push(E3(m, g, h)), f) break;
						m = m.return;
					}
					0 < d.length && (c = new l(c, u, null, n, i), s.push({
						event: c,
						listeners: d
					}));
				}
			}
			if (!(t & 7)) {
				e: {
					if (l = e === "mouseover" || e === "pointerover", c = e === "mouseout" || e === "pointerout", l && n !== ci && (u = n.relatedTarget || n.fromElement) && (Tn(u) || u[_n])) break e;
					(c || l) && (u = i.window === i ? i : (l = i.ownerDocument) ? l.defaultView || l.parentWindow : window, c ? (l = n.relatedTarget || n.toElement, c = r, (l = l ? Tn(l) : null) !== null && (f = a(l), d = l.tag, l !== f || d !== 5 && d !== 27 && d !== 6) && (l = null)) : (c = null, l = r), c !== l && (d = ca, g = "onMouseLeave", p = "onMouseEnter", m = "mouse", (e === "pointerout" || e === "pointerover") && (d = ba, g = "onPointerLeave", p = "onPointerEnter", m = "pointer"), f = c == null ? u : er(c), h = l == null ? u : er(l), u = new d(g, m + "leave", c, n, i), u.target = f, u.relatedTarget = h, g = null, Tn(i) === r && (d = new d(p, m + "enter", l, n, i), d.target = h, d.relatedTarget = f, g = d), f = g, d = c && l ? w(c, l, t6) : null, c !== null && n6(s, u, c, d, !1), l !== null && f !== null && n6(s, f, l, d, !0)));
				}
				e: {
					if (c = r ? er(r) : window, (l = c.nodeName && c.nodeName.toLowerCase()) === "select" || l === "input" && c.type === "file") var _ = _o;
					else if (uo(c)) {
						if (vo) _ = es;
						else {
							_ = To;
							var v = wo;
						}
					} else !(l = c.nodeName) || l.toLowerCase() !== "input" || c.type !== "checkbox" && c.type !== "radio" ? r && ri(r.elementType) && (_ = _o) : _ = Eo;
					if (_ &&= _(e, r)) {
						fo(s, _, n, i);
						break e;
					}
					v && v(e, c, r);
				}
				switch (v = r ? er(r) : window, e) {
					case "focusin":
						(uo(v) || v.contentEditable === "true") && (us = v, ds = r, fs = null);
						break;
					case "focusout":
						fs = ds = us = null;
						break;
					case "mousedown":
						ps = !0;
						break;
					case "contextmenu":
					case "mouseup":
					case "dragend":
						ps = !1, ms(s, n, i);
						break;
					case "selectionchange": if (ls) break;
					case "keydown":
					case "keyup": ms(s, n, i);
				}
				var y;
				if (eo) e: {
					switch (e) {
						case "compositionstart":
							var b = "onCompositionStart";
							break e;
						case "compositionend":
							b = "onCompositionEnd";
							break e;
						case "compositionupdate":
							b = "onCompositionUpdate";
							break e;
					}
					b = void 0;
				}
				else co ? oo(e, n) && (b = "onCompositionEnd") : e === "keydown" && n.keyCode === 229 && (b = "onCompositionStart");
				b && (ro && n.locale !== "ko" && (co || b !== "onCompositionStart" ? b === "onCompositionEnd" && co && (y = Si()) : (yi = i, bi = "value" in yi ? yi.value : yi.textContent, co = !0)), v = e6(r, b), 0 < v.length && (b = new pa(b, e, null, n, i), s.push({
					event: b,
					listeners: v
				}), (y || (y = so(n)) !== null) && (b.data = y))), (y = no ? function(e, t) {
					switch (e) {
						case "compositionend": return so(t);
						case "keypress": return t.which === 32 ? (ao = !0, io) : null;
						case "textInput": return (e = t.data) === io && ao ? null : e;
						default: return null;
					}
				}(e, n) : function(e, t) {
					if (co) return e === "compositionend" || !eo && oo(e, t) ? (e = Si(), xi = bi = yi = null, co = !1, e) : null;
					switch (e) {
						case "paste": return null;
						case "keypress":
							if (!(t.ctrlKey || t.altKey || t.metaKey) || t.ctrlKey && t.altKey) {
								if (t.char && 1 < t.char.length) return t.char;
								if (t.which) return String.fromCharCode(t.which);
							}
							return null;
						case "compositionend": return ro && t.locale !== "ko" ? null : t.data;
						default: return null;
					}
				}(e, n)) && (b = e6(r, "onBeforeInput"), 0 < b.length && (v = new pa("onBeforeInput", "beforeinput", null, n, i), s.push({
					event: v,
					listeners: b
				}), v.data = y)), function(e, t, n, r, i) {
					if (t === "submit" && n && n.stateNode === i) {
						var a = h3((i[gn] || null).action), o = r.submitter;
						o && (t = (t = o[gn] || null) ? h3(t.formAction) : o.getAttribute("formAction")) !== null && (a = t, o = null);
						var s = new ta("action", "action", null, r, i);
						e.push({
							event: s,
							listeners: [{
								instance: null,
								listener: function() {
									if (r.defaultPrevented) {
										if (o3 !== 0) {
											var e = new FormData(i, o);
											dh(n, {
												pending: !0,
												data: e,
												method: i.method,
												action: a
											}, null, e);
										}
									} else typeof a == "function" && (s.preventDefault(), e = new FormData(i, o), dh(n, {
										pending: !0,
										data: e,
										method: i.method,
										action: a
									}, a, e));
								},
								currentTarget: i
							}]
						});
					}
				}(s, e, r, n, i);
			}
			b3(s, t);
		});
	}
	function E3(e, t, n) {
		return {
			instance: e,
			listener: t,
			currentTarget: n
		};
	}
	function e6(e, t) {
		for (var n = t + "Capture", r = []; e !== null;) {
			var i = e, a = i.stateNode;
			if ((i = i.tag) !== 5 && i !== 26 && i !== 27 || a === null || ((i = hi(e, n)) != null && r.unshift(E3(e, i, a)), (i = hi(e, t)) != null && r.push(E3(e, i, a))), e.tag === 3) return r;
			e = e.return;
		}
		return [];
	}
	function t6(e) {
		if (e === null) return null;
		do
			e = e.return;
		while (e && e.tag !== 5 && e.tag !== 27);
		return e || null;
	}
	function n6(e, t, n, r, i) {
		for (var a = t._reactName, o = []; n !== null && n !== r;) {
			var s = n, c = s.alternate, l = s.stateNode;
			if (s = s.tag, c !== null && c === r) break;
			s !== 5 && s !== 26 && s !== 27 || l === null || (c = l, i ? (l = hi(n, a)) != null && o.unshift(E3(n, l, c)) : i || (l = hi(n, a)) != null && o.push(E3(n, l, c))), n = n.return;
		}
		o.length !== 0 && e.push({
			event: t,
			listeners: o
		});
	}
	var r6 = /\r\n?/g, i6 = /\u0000|\uFFFD/g;
	function a6(e) {
		return (typeof e == "string" ? e : "" + e).replace(r6, "\n").replace(i6, "");
	}
	function o6(e, t) {
		return t = a6(t), a6(e) === t;
	}
	function s6(e, t, n, r, a, o) {
		switch (n) {
			case "children":
				if (typeof r == "string") t === "body" || t === "textarea" && r === "" || Er(e, r);
				else if (typeof r == "number" || typeof r == "bigint") t !== "body" && Er(e, "" + r);
				else return;
				break;
			case "className":
				fr(e, "class", r);
				break;
			case "tabIndex":
				fr(e, "tabindex", r);
				break;
			case "dir":
			case "role":
			case "viewBox":
			case "width":
			case "height":
				fr(e, n, r);
				break;
			case "style":
				ni(e, r, o);
				return;
			case "data": if (t !== "object") {
				fr(e, "data", r);
				break;
			}
			case "src":
			case "href":
				if (r === "" && (t !== "a" || n !== "href") || r == null || typeof r == "function" || typeof r == "symbol" || typeof r == "boolean") {
					e.removeAttribute(n);
					break;
				}
				r = oi(r), e.setAttribute(n, r);
				break;
			case "action":
			case "formAction":
				if (typeof r == "function") {
					e.setAttribute(n, "javascript:throw new Error('A React form was unexpectedly submitted. If you called form.submit() manually, consider using form.requestSubmit() instead. If you\\'re trying to use event.stopPropagation() in a submit event handler, consider also calling event.preventDefault().')");
					break;
				}
				if (typeof o == "function" && (n === "formAction" ? (t !== "input" && s6(e, t, "name", a.name, a, null), s6(e, t, "formEncType", a.formEncType, a, null), s6(e, t, "formMethod", a.formMethod, a, null), s6(e, t, "formTarget", a.formTarget, a, null)) : (s6(e, t, "encType", a.encType, a, null), s6(e, t, "method", a.method, a, null), s6(e, t, "target", a.target, a, null))), r == null || typeof r == "symbol" || typeof r == "boolean") {
					e.removeAttribute(n);
					break;
				}
				r = oi(r), e.setAttribute(n, r);
				break;
			case "onClick":
				r != null && (e.onclick = si);
				return;
			case "onScroll":
				r != null && $("scroll", e);
				return;
			case "onScrollEnd":
				r != null && $("scrollend", e);
				return;
			case "dangerouslySetInnerHTML":
				if (r != null) {
					if (typeof r != "object" || !("__html" in r)) throw Error(i(61));
					if ((n = r.__html) != null) {
						if (a.children != null) throw Error(i(60));
						o?.__html !== n && (e.innerHTML = n);
					}
				}
				break;
			case "multiple":
				e.multiple = r && typeof r != "function" && typeof r != "symbol";
				break;
			case "muted":
				e.muted = r && typeof r != "function" && typeof r != "symbol";
				break;
			case "suppressContentEditableWarning":
			case "suppressHydrationWarning":
			case "defaultValue":
			case "defaultChecked":
			case "innerHTML":
			case "ref":
			case "autoFocus": break;
			case "xlinkHref":
				if (r == null || typeof r == "function" || typeof r == "boolean" || typeof r == "symbol") {
					e.removeAttribute("xlink:href");
					break;
				}
				n = oi(r), e.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", n);
				break;
			case "contentEditable":
			case "spellCheck":
			case "draggable":
			case "value":
			case "autoReverse":
			case "externalResourcesRequired":
			case "focusable":
			case "preserveAlpha":
				r != null && typeof r != "function" && typeof r != "symbol" ? e.setAttribute(n, r) : e.removeAttribute(n);
				break;
			case "inert":
			case "allowFullScreen":
			case "async":
			case "autoPlay":
			case "controls":
			case "credentialless":
			case "default":
			case "defer":
			case "disabled":
			case "disablePictureInPicture":
			case "disableRemotePlayback":
			case "formNoValidate":
			case "hidden":
			case "loop":
			case "noModule":
			case "noValidate":
			case "open":
			case "playsInline":
			case "readOnly":
			case "required":
			case "reversed":
			case "scoped":
			case "seamless":
			case "itemScope":
				r && typeof r != "function" && typeof r != "symbol" ? e.setAttribute(n, "") : e.removeAttribute(n);
				break;
			case "capture":
			case "download":
				!0 === r ? e.setAttribute(n, "") : !1 !== r && r != null && typeof r != "function" && typeof r != "symbol" ? e.setAttribute(n, r) : e.removeAttribute(n);
				break;
			case "cols":
			case "rows":
			case "size":
			case "span":
				r != null && typeof r != "function" && typeof r != "symbol" && !isNaN(r) && 1 <= r ? e.setAttribute(n, r) : e.removeAttribute(n);
				break;
			case "rowSpan":
			case "start":
				r == null || typeof r == "function" || typeof r == "symbol" || isNaN(r) ? e.removeAttribute(n) : e.setAttribute(n, r);
				break;
			case "popover":
				$("beforetoggle", e), $("toggle", e), dr(e, "popover", r);
				break;
			case "xlinkActuate":
				pr(e, "http://www.w3.org/1999/xlink", "xlink:actuate", r);
				break;
			case "xlinkArcrole":
				pr(e, "http://www.w3.org/1999/xlink", "xlink:arcrole", r);
				break;
			case "xlinkRole":
				pr(e, "http://www.w3.org/1999/xlink", "xlink:role", r);
				break;
			case "xlinkShow":
				pr(e, "http://www.w3.org/1999/xlink", "xlink:show", r);
				break;
			case "xlinkTitle":
				pr(e, "http://www.w3.org/1999/xlink", "xlink:title", r);
				break;
			case "xlinkType":
				pr(e, "http://www.w3.org/1999/xlink", "xlink:type", r);
				break;
			case "xmlBase":
				pr(e, "http://www.w3.org/XML/1998/namespace", "xml:base", r);
				break;
			case "xmlLang":
				pr(e, "http://www.w3.org/XML/1998/namespace", "xml:lang", r);
				break;
			case "xmlSpace":
				pr(e, "http://www.w3.org/XML/1998/namespace", "xml:space", r);
				break;
			case "is":
				dr(e, "is", r);
				break;
			case "innerText":
			case "textContent": return;
			default: if (!(2 < n.length) || n[0] !== "o" && n[0] !== "O" || n[1] !== "n" && n[1] !== "N") n = ii.get(n) || n, dr(e, n, r);
			else return;
		}
		W = !0;
	}
	function c6(e, t, n, r, a, o) {
		switch (n) {
			case "style":
				ni(e, r, o);
				return;
			case "dangerouslySetInnerHTML":
				if (r != null) {
					if (typeof r != "object" || !("__html" in r)) throw Error(i(61));
					if ((n = r.__html) != null) {
						if (a.children != null) throw Error(i(60));
						o?.__html !== n && (e.innerHTML = n);
					}
				}
				break;
			case "children":
				if (typeof r == "string") Er(e, r);
				else if (typeof r == "number" || typeof r == "bigint") Er(e, "" + r);
				else return;
				break;
			case "onScroll":
				r != null && $("scroll", e);
				return;
			case "onScrollEnd":
				r != null && $("scrollend", e);
				return;
			case "onClick":
				r != null && (e.onclick = si);
				return;
			case "suppressContentEditableWarning":
			case "suppressHydrationWarning":
			case "innerHTML":
			case "ref":
			case "innerText":
			case "textContent": return;
			default:
				if (!ar.hasOwnProperty(n)) e: {
					if (n[0] === "o" && n[1] === "n" && (a = n.endsWith("Capture"), o = n.slice(2, a ? n.length - 7 : void 0), t = e[gn] || null, typeof (t = t == null ? null : t[n]) == "function" && e.removeEventListener(o, t, a), typeof r == "function")) {
						typeof t != "function" && t !== null && (n in e ? e[n] = null : e.hasAttribute(n) && e.removeAttribute(n)), e.addEventListener(o, r, a);
						break e;
					}
					W = !0, n in e ? e[n] = r : !0 === r ? e.setAttribute(n, "") : dr(e, n, r);
				}
				return;
		}
		W = !0;
	}
	function l6(e, t, n) {
		switch (t) {
			case "div":
			case "span":
			case "svg":
			case "path":
			case "a":
			case "g":
			case "p":
			case "li": break;
			case "img":
				$("error", e), $("load", e);
				var r = !1, a = !1, o;
				for (o in n) if (n.hasOwnProperty(o)) {
					var s = n[o];
					if (s != null) switch (o) {
						case "src":
							r = !0;
							break;
						case "srcSet":
							a = !0;
							break;
						case "children":
						case "dangerouslySetInnerHTML": throw Error(i(137, t));
						default: s6(e, t, o, s, n, null);
					}
				}
				a && s6(e, t, "srcSet", n.srcSet, n, null), r && s6(e, t, "src", n.src, n, null);
				return;
			case "input":
				$("invalid", e);
				var c = o = s = a = null, l = null, u = null;
				for (r in n) if (n.hasOwnProperty(r)) {
					var d = n[r];
					if (d != null) switch (r) {
						case "name":
							a = d;
							break;
						case "type":
							s = d;
							break;
						case "checked":
							l = d;
							break;
						case "defaultChecked":
							u = d;
							break;
						case "value":
							o = d;
							break;
						case "defaultValue":
							c = d;
							break;
						case "children":
						case "dangerouslySetInnerHTML":
							if (d != null) throw Error(i(137, t));
							break;
						default: s6(e, t, r, d, n, null);
					}
				}
				xr(e, o, c, l, u, s, a, !1);
				return;
			case "select":
				for (a in $("invalid", e), r = s = o = null, n) if (n.hasOwnProperty(a) && (c = n[a]) != null) switch (a) {
					case "value":
						o = c;
						break;
					case "defaultValue":
						s = c;
						break;
					case "multiple": r = c;
					default: s6(e, t, a, c, n, null);
				}
				t = o, n = s, e.multiple = !!r, t == null ? n != null && Cr(e, !!r, n, !0) : Cr(e, !!r, t, !1);
				return;
			case "textarea":
				for (s in $("invalid", e), o = a = r = null, n) if (n.hasOwnProperty(s) && (c = n[s]) != null) switch (s) {
					case "value":
						r = c;
						break;
					case "defaultValue":
						a = c;
						break;
					case "children":
						o = c;
						break;
					case "dangerouslySetInnerHTML":
						if (c != null) throw Error(i(91));
						break;
					default: s6(e, t, s, c, n, null);
				}
				Tr(e, r, a, o);
				return;
			case "option":
				for (l in n) n.hasOwnProperty(l) && (r = n[l]) != null && (l === "selected" ? e.selected = r && typeof r != "function" && typeof r != "symbol" : s6(e, t, l, r, n, null));
				return;
			case "dialog":
				$("beforetoggle", e), $("toggle", e), $("cancel", e), $("close", e);
				break;
			case "iframe":
			case "object":
				$("load", e);
				break;
			case "video":
			case "audio":
				for (r = 0; r < v3.length; r++) $(v3[r], e);
				break;
			case "image":
				$("error", e), $("load", e);
				break;
			case "details":
				$("toggle", e);
				break;
			case "embed":
			case "source":
			case "link": $("error", e), $("load", e);
			case "area":
			case "base":
			case "br":
			case "col":
			case "hr":
			case "keygen":
			case "meta":
			case "param":
			case "track":
			case "wbr":
			case "menuitem":
				for (u in n) if (n.hasOwnProperty(u) && (r = n[u]) != null) switch (u) {
					case "children":
					case "dangerouslySetInnerHTML": throw Error(i(137, t));
					default: s6(e, t, u, r, n, null);
				}
				return;
			default: if (ri(t)) {
				for (d in n) n.hasOwnProperty(d) && (r = n[d]) !== void 0 && c6(e, t, d, r, n, void 0);
				return;
			}
		}
		for (c in n) n.hasOwnProperty(c) && (r = n[c]) != null && s6(e, t, c, r, n, null);
	}
	var u6 = {};
	function d6(e, t, n, r) {
		switch (t) {
			case "div":
			case "span":
			case "svg":
			case "path":
			case "a":
			case "g":
			case "p":
			case "li": break;
			case "input":
				var a = null, o = null, s = null, c = null, l = null, u = null, d = null;
				for (m in n) {
					var f = n[m];
					if (n.hasOwnProperty(m) && f != null) switch (m) {
						case "checked":
						case "value": break;
						case "defaultValue": l = f;
						default: r.hasOwnProperty(m) || s6(e, t, m, null, r, f);
					}
				}
				for (var p in r) {
					var m = r[p];
					if (f = n[p], r.hasOwnProperty(p) && (m != null || f != null)) switch (p) {
						case "type":
							m !== f && (W = !0), o = m;
							break;
						case "name":
							m !== f && (W = !0), a = m;
							break;
						case "checked":
							m !== f && (W = !0), u = m;
							break;
						case "defaultChecked":
							m !== f && (W = !0), d = m;
							break;
						case "value":
							m !== f && (W = !0), s = m;
							break;
						case "defaultValue":
							m !== f && (W = !0), c = m;
							break;
						case "children":
						case "dangerouslySetInnerHTML":
							if (m != null) throw Error(i(137, t));
							break;
						default: m !== f && s6(e, t, p, m, r, f);
					}
				}
				br(e, s, c, l, u, d, o, a);
				return;
			case "select":
				for (o in m = s = c = p = null, n) if (l = n[o], n.hasOwnProperty(o) && l != null) switch (o) {
					case "value": break;
					case "multiple": m = l;
					default: r.hasOwnProperty(o) || s6(e, t, o, null, r, l);
				}
				for (a in r) if (o = r[a], l = n[a], r.hasOwnProperty(a) && (o != null || l != null)) switch (a) {
					case "value":
						o !== l && (W = !0), p = o;
						break;
					case "defaultValue":
						o !== l && (W = !0), c = o;
						break;
					case "multiple": o !== l && (W = !0), s = o;
					default: o !== l && s6(e, t, a, o, r, l);
				}
				t = c, n = s, r = m, p == null ? !!r != !!n && (t == null ? Cr(e, !!n, n ? [] : "", !1) : Cr(e, !!n, t, !0)) : Cr(e, !!n, p, !1);
				return;
			case "textarea":
				for (c in m = p = null, n) if (a = n[c], n.hasOwnProperty(c) && a != null && !r.hasOwnProperty(c)) switch (c) {
					case "value":
					case "children": break;
					default: s6(e, t, c, null, r, a);
				}
				for (s in r) if (a = r[s], o = n[s], r.hasOwnProperty(s) && (a != null || o != null)) switch (s) {
					case "value":
						a !== o && (W = !0), p = a;
						break;
					case "defaultValue":
						a !== o && (W = !0), m = a;
						break;
					case "children": break;
					case "dangerouslySetInnerHTML":
						if (a != null) throw Error(i(91));
						break;
					default: a !== o && s6(e, t, s, a, r, o);
				}
				wr(e, p, m);
				return;
			case "option":
				for (var h in n) p = n[h], n.hasOwnProperty(h) && p != null && !r.hasOwnProperty(h) && (h === "selected" ? e.selected = !1 : s6(e, t, h, null, r, p));
				for (l in r) p = r[l], m = n[l], r.hasOwnProperty(l) && p !== m && (p != null || m != null) && (l === "selected" ? (p !== m && (W = !0), e.selected = p && typeof p != "function" && typeof p != "symbol") : s6(e, t, l, p, r, m));
				return;
			case "img":
			case "link":
			case "area":
			case "base":
			case "br":
			case "col":
			case "embed":
			case "hr":
			case "keygen":
			case "meta":
			case "param":
			case "source":
			case "track":
			case "wbr":
			case "menuitem":
				for (var g in n) p = n[g], n.hasOwnProperty(g) && p != null && !r.hasOwnProperty(g) && s6(e, t, g, null, r, p);
				for (u in r) if (p = r[u], m = n[u], r.hasOwnProperty(u) && p !== m && (p != null || m != null)) switch (u) {
					case "children":
					case "dangerouslySetInnerHTML":
						if (p != null) throw Error(i(137, t));
						break;
					default: s6(e, t, u, p, r, m);
				}
				return;
			default: if (ri(t)) {
				for (var _ in n) p = n[_], n.hasOwnProperty(_) && p !== void 0 && !r.hasOwnProperty(_) && c6(e, t, _, void 0, r, p);
				for (d in r) p = r[d], m = n[d], !r.hasOwnProperty(d) || p === m || p === void 0 && m === void 0 || c6(e, t, d, p, r, m);
				return;
			}
		}
		for (var v in n) p = n[v], n.hasOwnProperty(v) && p != null && !r.hasOwnProperty(v) && s6(e, t, v, null, r, p);
		for (f in r) p = r[f], m = n[f], !r.hasOwnProperty(f) || p === m || p == null && m == null || s6(e, t, f, p, r, m);
	}
	function f6(e) {
		switch (e) {
			case "css":
			case "script":
			case "font":
			case "img":
			case "image":
			case "input":
			case "link": return !0;
			default: return !1;
		}
	}
	var p6 = null, m6 = null;
	function h6(e) {
		return e.nodeType === 9 ? e : e.ownerDocument;
	}
	function g6(e) {
		switch (e) {
			case "http://www.w3.org/2000/svg": return 1;
			case "http://www.w3.org/1998/Math/MathML": return 2;
			default: return 0;
		}
	}
	function _6(e, t) {
		if (e === 0) switch (t) {
			case "svg": return 1;
			case "math": return 2;
			default: return 0;
		}
		return e === 1 && t === "foreignObject" ? 0 : e;
	}
	function v6(e, t, n, r) {
		return n = h6(n).createElement(e), n[hn] = r, n[gn] = t, l6(n, e, t), nr(n), n;
	}
	function y6(e, t) {
		return e === "textarea" || e === "noscript" || typeof t.children == "string" || typeof t.children == "number" || typeof t.children == "bigint" || typeof t.dangerouslySetInnerHTML == "object" && t.dangerouslySetInnerHTML !== null && t.dangerouslySetInnerHTML.__html != null;
	}
	var b6 = null, x6 = typeof setTimeout == "function" ? setTimeout : void 0, S6 = typeof clearTimeout == "function" ? clearTimeout : void 0, C6 = typeof Promise == "function" ? Promise : void 0, w6 = typeof requestAnimationFrame == "function" ? requestAnimationFrame : x6, T6 = typeof queueMicrotask == "function" ? queueMicrotask : C6 === void 0 ? x6 : function(e) {
		return C6.resolve(null).then(e).catch(E6);
	};
	function E6(e) {
		setTimeout(function() {
			throw e;
		});
	}
	function eb(e) {
		return e === "head";
	}
	function tb(e, t) {
		var n = t, r = 0;
		do {
			var i = n.nextSibling;
			if (e.removeChild(n), i && i.nodeType === 8) {
				if ((n = i.data) === "/$" || n === "/&") {
					if (r === 0) {
						e.removeChild(i), t7(t);
						return;
					}
					r--;
				} else if (n === "$" || n === "$?" || n === "$~" || n === "$!" || n === "&") r++;
				else if (n === "html") _8(e.ownerDocument.documentElement);
				else if (n === "head") {
					n = e.ownerDocument.head, _8(n);
					for (var a = n.firstChild; a;) {
						var o = a.nextSibling, s = a.nodeName;
						a[Sn] || s === "SCRIPT" || s === "STYLE" || s === "LINK" && a.rel.toLowerCase() === "stylesheet" || n.removeChild(a), a = o;
					}
				} else n === "body" && _8(e.ownerDocument.body);
			}
			n = i;
		} while (n);
		t7(t);
	}
	function nb(e, t) {
		var n = e;
		e = 0;
		do {
			var r = n.nextSibling;
			if (n.nodeType === 1 ? t ? (n._stashedDisplay = n.style.display, n.style.display = "none") : (n.style.display = n._stashedDisplay || "", n.getAttribute("style") === "" && n.removeAttribute("style")) : n.nodeType === 3 && (t ? (n._stashedText = n.nodeValue, n.nodeValue = "") : n.nodeValue = n._stashedText || ""), r && r.nodeType === 8) {
				if ((n = r.data) === "/$") {
					if (e === 0) break;
					e--;
				} else n !== "$" && n !== "$?" && n !== "$~" && n !== "$!" || e++;
			}
			n = r;
		} while (n);
	}
	function rb(e, t, n) {
		if (t = CSS.escape(t) === t ? t : "r-" + btoa(t).replace(/=/g, ""), e.style.viewTransitionName = t, n != null && (e.style.viewTransitionClass = n), (n = getComputedStyle(e)).display === "inline") {
			if ((t = e.getClientRects()).length === 1) var r = 1;
			else for (var i = r = 0; i < t.length; i++) {
				var a = t[i];
				0 < a.width && 0 < a.height && r++;
			}
			r === 1 && (e = e.style, e.display = t.length === 1 ? "inline-block" : "block", e.marginTop = "-" + n.paddingTop, e.marginBottom = "-" + n.paddingBottom);
		}
	}
	function ib(e, t) {
		e = e.style, t = t.style;
		var n = t == null ? null : t.hasOwnProperty("viewTransitionName") ? t.viewTransitionName : t.hasOwnProperty("view-transition-name") ? t["view-transition-name"] : null;
		e.viewTransitionName = n == null || typeof n == "boolean" ? "" : ("" + n).trim(), n = t == null ? null : t.hasOwnProperty("viewTransitionClass") ? t.viewTransitionClass : t.hasOwnProperty("view-transition-class") ? t["view-transition-class"] : null, e.viewTransitionClass = n == null || typeof n == "boolean" ? "" : ("" + n).trim(), e.display === "inline-block" && (t == null ? e.display = e.margin = "" : (n = t.display, e.display = n == null || typeof n == "boolean" ? "" : n, (n = t.margin) == null ? (n = t.hasOwnProperty("marginTop") ? t.marginTop : t["margin-top"], e.marginTop = n == null || typeof n == "boolean" ? "" : n, t = t.hasOwnProperty("marginBottom") ? t.marginBottom : t["margin-bottom"], e.marginBottom = t == null || typeof t == "boolean" ? "" : t) : e.margin = n));
	}
	function ab(e, t, n) {
		return n = n.ownerDocument.defaultView, {
			rect: e,
			abs: t.position === "absolute" || t.position === "fixed",
			clip: t.clipPath !== "none" || t.overflow !== "visible" || t.filter !== "none" || t.mask !== "none" || t.mask !== "none" || t.borderRadius !== "0px",
			view: 0 <= e.bottom && 0 <= e.right && e.top <= n.innerHeight && e.left <= n.innerWidth
		};
	}
	function ob(e) {
		return ab(e.getBoundingClientRect(), getComputedStyle(e), e);
	}
	function sb(e) {
		var t = e.getBoundingClientRect();
		t = new DOMRect(t.x + 2e4, t.y + 2e4, t.width, t.height);
		var n = getComputedStyle(e);
		return ab(t, n, e);
	}
	function cb(e) {
		return e.documentElement.clientHeight;
	}
	function lb(e) {
		this.addEventListener("load", e), this.addEventListener("error", e);
	}
	function ub(e, t) {
		this._scope = document.documentElement, this._selector = "::view-transition-" + e + "(" + t + ")";
	}
	function db(e) {
		return {
			name: e,
			group: new ub("group", e),
			imagePair: new ub("image-pair", e),
			old: new ub("old", e),
			new: new ub("new", e)
		};
	}
	function fb(e) {
		this._fragmentFiber = e, this._observers = this._eventListeners = null;
	}
	function pb(e, t, n, r) {
		return v(e).addEventListener(t, n, r), !1;
	}
	function mb(e, t, n, r) {
		return v(e).removeEventListener(t, n, r), !1;
	}
	function hb(e) {
		return e != null && typeof e != "boolean" && (!0 === e.once || e.signal instanceof AbortSignal) ? {
			capture: e.capture,
			passive: e.passive
		} : e;
	}
	function gb(e) {
		return e == null ? "c=0" : typeof e == "boolean" ? "c=" + (e ? "1" : "0") : "c=" + (e.capture ? "1" : "0");
	}
	function _b(e, t, n, r) {
		if (e.length === 0) return -1;
		r = gb(r);
		for (var i = 0; i < e.length; i++) {
			var a = e[i];
			if (a.type === t && a.listener === n && gb(a.optionsOrUseCapture) === r) return i;
		}
		return -1;
	}
	function vb(e, t) {
		return e.tag !== 6 && (e = v(e), function(e, t) {
			function n() {
				r = !0;
			}
			if (e.ownerDocument.activeElement === e) return !0;
			var r = !1;
			try {
				e.ownerDocument.addEventListener("focus", n, !0), (e.focus || HTMLElement.prototype.focus).call(e, t);
			} finally {
				e.ownerDocument.removeEventListener("focus", n, !0);
			}
			return r;
		}(e, t));
	}
	function yb(e, t) {
		return t.push(e), !1;
	}
	function bb(e, t) {
		return e.tag === 6 ? !1 : (e = v(e)) === t || e.contains(t) ? (t.blur(), !0) : !1;
	}
	function xb(e, t) {
		return e.tag === 6 || (e = v(e), t.observe(e)), !1;
	}
	ub.prototype.animate = function(e, t) {
		return t = typeof t == "number" ? { duration: t } : T({}, t), t.pseudoElement = this._selector, this._scope.animate(e, t);
	}, ub.prototype.getAnimations = function() {
		for (var e = this._scope, t = this._selector, n = e.getAnimations({ subtree: !0 }), r = [], i = 0; i < n.length; i++) {
			var a = n[i].effect;
			a !== null && a.target === e && a.pseudoElement === t && r.push(n[i]);
		}
		return r;
	}, ub.prototype.getComputedStyle = function() {
		return getComputedStyle(this._scope, this._selector);
	}, fb.prototype.addEventListener = function(e, t, n) {
		var r = null, i = null;
		if (!(n != null && typeof n != "boolean" && (r = n.signal || null) !== null && r.aborted)) {
			this._eventListeners === null && (this._eventListeners = []);
			var a = this._eventListeners;
			if (_b(a, e, t, n) === -1) {
				var o = this, s = t;
				n != null && typeof n != "boolean" && !0 === n.once && (s = function(r) {
					o.removeEventListener(e, t, n), typeof t == "function" ? t.call(this, r) : t.handleEvent(r);
				}), r !== null && (i = o.removeEventListener.bind(o, e, t, n), r.addEventListener("abort", i, { once: !0 }), i = r.removeEventListener.bind(r, "abort", i)), r = hb(n), a.push({
					type: e,
					listener: t,
					optionsOrUseCapture: n,
					attachedListener: s,
					cleanup: i
				}), d(this._fragmentFiber.child, !1, pb, e, s, r);
			}
			this._eventListeners = a;
		}
	}, fb.prototype.removeEventListener = function(e, t, n) {
		var r = this._eventListeners;
		if (r !== null && (t = _b(r, e, t, n)) !== -1) {
			var i = r[t];
			n = i.attachedListener;
			var a = i.cleanup;
			i = hb(i.optionsOrUseCapture), d(this._fragmentFiber.child, !1, mb, e, n, i), r.splice(t, 1), a !== null && a();
		}
	}, fb.prototype.dispatchEvent = function(e) {
		var t = p(this._fragmentFiber);
		if (t === null) return !0;
		t = v(t);
		var n = this._eventListeners;
		if (n !== null && 0 < n.length || !e.bubbles) {
			var r = t.nodeType === 9 ? t.createComment("") : document.createTextNode("");
			if (n) for (var i = 0; i < n.length; i++) {
				var a = n[i];
				r.addEventListener(a.type, a.attachedListener, hb(a.optionsOrUseCapture));
			}
			if (t.appendChild(r), e = r.dispatchEvent(e), n) for (i = 0; i < n.length; i++) a = n[i], r.removeEventListener(a.type, a.attachedListener, hb(a.optionsOrUseCapture));
			return t.removeChild(r), e;
		}
		return t.dispatchEvent(e);
	}, fb.prototype.focus = function(e) {
		d(this._fragmentFiber.child, !0, vb, e, void 0, void 0);
	}, fb.prototype.focusLast = function(e) {
		var t = [];
		d(this._fragmentFiber.child, !0, yb, t, void 0, void 0);
		for (var n = t.length - 1; 0 <= n && !vb(t[n], e); n--);
	}, fb.prototype.blur = function() {
		var e = p(this._fragmentFiber);
		e !== null && (e = v(e), (e = h6(e).activeElement) !== null && d(this._fragmentFiber.child, !1, bb, e, void 0, void 0));
	}, fb.prototype.observeUsing = function(e) {
		this._observers === null && (this._observers = /* @__PURE__ */ new Set()), this._observers.add(e), d(this._fragmentFiber.child, !1, xb, e, void 0, void 0);
	}, fb.prototype.unobserveUsing = function(e) {
		var t = this._observers;
		if (t !== null && t.has(e)) {
			t.delete(e), d(this._fragmentFiber.child, !1, Sb, e, void 0, void 0);
			for (var n = t = 0; n < Cb.length; n++) {
				var r = Cb[n];
				r.fragmentInstance === this && r.observer === e ? e.unobserve(r.instance) : Cb[t++] = r;
			}
			Cb.length = t;
		}
	};
	function Sb(e, t) {
		return e.tag === 6 || (e = v(e), t.unobserve(e)), !1;
	}
	var Cb = [], wb = !1;
	function Tb(e, t) {
		if (e.tag === 6) {
			e = e.stateNode;
			var n = e.ownerDocument.createRange();
			n.selectNodeContents(e), t.push.apply(t, n.getClientRects());
		} else e = v(e), t.push.apply(t, e.getClientRects());
		return !1;
	}
	function Eb(e, t) {
		var n = e.ownerDocument.createRange();
		n.selectNodeContents(e), e = n.getBoundingClientRect(), window.scrollTo(window.scrollX + e.left, t ? window.scrollY + e.top : window.scrollY + e.bottom - window.innerHeight);
	}
	fb.prototype.getClientRects = function() {
		var e = [];
		return d(this._fragmentFiber.child, !1, Tb, e, void 0, void 0), e;
	}, fb.prototype.getRootNode = function(e) {
		var t = p(this._fragmentFiber);
		return t === null ? this : v(t).getRootNode(e);
	}, fb.prototype.compareDocumentPosition = function(e) {
		var t = p(this._fragmentFiber);
		if (t === null) return Node.DOCUMENT_POSITION_DISCONNECTED;
		var n = [];
		d(this._fragmentFiber.child, !1, yb, n, void 0, void 0);
		var r = v(t);
		if (n.length === 0) {
			if (n = r, h(this._fragmentFiber)) {
				e: {
					for (t = this._fragmentFiber.return; t !== null;) {
						if (t.tag === 4) {
							t = t.stateNode.containerInfo;
							break e;
						}
						if (t.tag === 3 || t.tag === 5 || t.tag === 27) break;
						t = t.return;
					}
					t = null;
				}
				t != null && (n = t);
			}
			t = this._fragmentFiber;
			var i = r = n.compareDocumentPosition(e);
			return n === e ? i = Node.DOCUMENT_POSITION_CONTAINS : r & Node.DOCUMENT_POSITION_CONTAINED_BY && ((n = g(t)[1]) === null ? i = Node.DOCUMENT_POSITION_PRECEDING : (e = v(n).compareDocumentPosition(e), i = e === 0 || e & Node.DOCUMENT_POSITION_FOLLOWING ? Node.DOCUMENT_POSITION_FOLLOWING : Node.DOCUMENT_POSITION_PRECEDING)), i |= Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC;
		}
		t = v(n[0]), i = v(n[n.length - 1]);
		var a = h(this._fragmentFiber) ? t.parentElement : r;
		if (a == null) return Node.DOCUMENT_POSITION_DISCONNECTED;
		r = a.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_CONTAINED_BY, a = a.compareDocumentPosition(i) & Node.DOCUMENT_POSITION_CONTAINED_BY;
		var o = t.compareDocumentPosition(e), s = i.compareDocumentPosition(e), c = o & Node.DOCUMENT_POSITION_CONTAINED_BY || s & Node.DOCUMENT_POSITION_CONTAINED_BY;
		return s = r && a && o & Node.DOCUMENT_POSITION_FOLLOWING && s & Node.DOCUMENT_POSITION_PRECEDING, (t = r && t === e || a && i === e || c || s ? Node.DOCUMENT_POSITION_CONTAINED_BY : !r && t === e || !a && i === e ? Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC : o) & Node.DOCUMENT_POSITION_DISCONNECTED || t & Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC || function(e, t, n, r, i) {
			var a = Tn(i);
			if (e & Node.DOCUMENT_POSITION_CONTAINED_BY) {
				if (n = !!a) e: {
					for (; a !== null;) {
						if (a.tag === 7 && (a === t || a.alternate === t)) {
							n = !0;
							break e;
						}
						a = a.return;
					}
					n = !1;
				}
				return n;
			}
			if (e & Node.DOCUMENT_POSITION_CONTAINS) {
				if (a === null) return a = i.ownerDocument, i === a || i === a.documentElement || i === a.body;
				e: {
					for (a = t, t = p(t); a !== null;) {
						if (!(a.tag !== 5 && a.tag !== 3 && a.tag !== 27 || a !== t && a.alternate !== t)) {
							a = !0;
							break e;
						}
						a = a.return;
					}
					a = !1;
				}
				return a;
			}
			return e & Node.DOCUMENT_POSITION_PRECEDING ? ((t = !!a) && !(t = a === n) && ((t = w(n, a, C)) === null ? t = !1 : (d(t, !0, x, a, n), a = y, y = null, t = a !== null)), t) : e & Node.DOCUMENT_POSITION_FOLLOWING ? ((t = !!a) && !(t = a === r) && ((t = w(r, a, C)) === null ? t = !1 : (d(t, !0, S, a, r), a = y, b = y = null, t = a !== null)), t) : !1;
		}(t, this._fragmentFiber, n[0], n[n.length - 1], e) ? t : Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC;
	}, fb.prototype.scrollIntoView = function(e) {
		if (typeof e == "object") throw Error(i(566));
		var t = [];
		d(this._fragmentFiber.child, !1, yb, t, void 0, void 0);
		var n = !1 !== e;
		if (t.length === 0) {
			var r = g(this._fragmentFiber);
			if ((r = n ? r[1] || r[0] || p(this._fragmentFiber) : r[0] || r[1]) === null) return;
			if (r.tag === 6) {
				e = v(r), Eb(e, n);
				return;
			}
			if ((r = v(r)).nodeType !== 9) {
				if (r.nodeType === 11) {
					(n = "host" in r ? r.host : null) !== null && n.scrollIntoView(e);
					return;
				}
				r.scrollIntoView(e);
			}
		}
		for (r = n ? t.length - 1 : 0; r !== (n ? -1 : t.length);) {
			var a = t[r];
			a.tag === 6 ? (a = v(a), Eb(a, n)) : v(a).scrollIntoView(e), r += n ? -1 : 1;
		}
	};
	function e8(e, t) {
		return e = v(e), t8(e, t), !1;
	}
	function t8(e, t) {
		e.reactFragments ??= /* @__PURE__ */ new Set(), e.reactFragments.add(t);
	}
	function n8(e, t) {
		var n = t._eventListeners;
		if (n !== null) for (var r = 0; r < n.length; r++) {
			var i = n[r];
			e.addEventListener(i.type, i.attachedListener, hb(i.optionsOrUseCapture));
		}
		e.nodeType !== 3 && ((n = t._observers) !== null && n.forEach(function(n) {
			for (var r = 0, i = 0; i < Cb.length; i++) {
				var a = Cb[i];
				(a.fragmentInstance !== t || a.observer !== n || a.instance !== e) && (Cb[r++] = a);
			}
			Cb.length = r, n.observe(e);
		}), t8(e, t));
	}
	function r8(e, t) {
		var n = t._eventListeners;
		if (n !== null) for (var r = 0; r < n.length; r++) {
			var i = n[r];
			e.removeEventListener(i.type, i.attachedListener, hb(i.optionsOrUseCapture));
		}
		e.nodeType !== 3 && ((n = t._observers) !== null && n.forEach(function(n) {
			typeof n.rootMargin == "string" ? function(e, t, n) {
				Cb.push({
					fragmentInstance: e,
					observer: t,
					instance: n
				}), wb || (wb = !0, function(e) {
					w6(function() {
						w6(function(t) {
							return e(t);
						});
					});
				}(function() {
					wb = !1;
					var e = Cb;
					Cb = [];
					for (var t = 0; t < e.length; t++) {
						var n = e[t];
						n.observer.unobserve(n.instance);
					}
				}));
			}(t, n, e) : n.unobserve(e);
		}), e.reactFragments != null && e.reactFragments.delete(t));
	}
	function i8(e) {
		var t = e.firstChild;
		for (t && t.nodeType === 10 && (t = t.nextSibling); t;) {
			var n = t;
			switch (t = t.nextSibling, n.nodeName) {
				case "HTML":
				case "HEAD":
				case "BODY":
					i8(n), wn(n);
					continue;
				case "SCRIPT":
				case "STYLE": continue;
				case "LINK": if (n.rel.toLowerCase() === "stylesheet") continue;
			}
			e.removeChild(n);
		}
	}
	function a8(e, t, n, r) {
		for (; e.nodeType === 1;) {
			var i = n;
			if (e.nodeName.toLowerCase() !== t.toLowerCase()) {
				if (!r && (e.nodeName !== "INPUT" || e.type !== "hidden")) break;
			} else if (!r) {
				if (t === "input" && e.type === "hidden") {
					var a = i.name == null ? null : "" + i.name;
					if (i.type === "hidden" && e.getAttribute("name") === a) return e;
				} else return e;
			} else if (!e[Sn]) switch (t) {
				case "meta":
					if (!e.hasAttribute("itemprop")) break;
					return e;
				case "link":
					if ((a = e.getAttribute("rel")) === "stylesheet" && e.hasAttribute("data-precedence") || a !== i.rel || e.getAttribute("href") !== (i.href == null || i.href === "" ? null : i.href) || e.getAttribute("crossorigin") !== (i.crossOrigin == null ? null : i.crossOrigin) || e.getAttribute("title") !== (i.title == null ? null : i.title)) break;
					return e;
				case "style":
					if (e.hasAttribute("data-precedence")) break;
					return e;
				case "script":
					if (((a = e.getAttribute("src")) !== (i.src == null ? null : i.src) || e.getAttribute("type") !== (i.type == null ? null : i.type) || e.getAttribute("crossorigin") !== (i.crossOrigin == null ? null : i.crossOrigin)) && a && e.hasAttribute("async") && !e.hasAttribute("itemprop")) break;
					return e;
				default: return e;
			}
			if ((e = d8(e.nextSibling)) === null) break;
		}
		return null;
	}
	function o8(e, t, n) {
		if (t === "") return null;
		for (; e.nodeType !== 3;) if ((e.nodeType !== 1 || e.nodeName !== "INPUT" || e.type !== "hidden") && !n || (e = d8(e.nextSibling)) === null) return null;
		return e;
	}
	function s8(e, t) {
		for (; e.nodeType !== 8;) if ((e.nodeType !== 1 || e.nodeName !== "INPUT" || e.type !== "hidden") && !t || (e = d8(e.nextSibling)) === null) return null;
		return e;
	}
	function c8(e) {
		return e.data === "$?" || e.data === "$~";
	}
	function l8(e) {
		return e.data === "$!" || e.data === "$?" && e.ownerDocument.readyState !== "loading";
	}
	function u8(e, t) {
		var n = e.ownerDocument;
		if (e.data === "$~") e._reactRetry = t;
		else if (e.data !== "$?" || n.readyState !== "loading") t();
		else {
			var r = function() {
				t(), n.removeEventListener("DOMContentLoaded", r);
			};
			n.addEventListener("DOMContentLoaded", r), e._reactRetry = r;
		}
	}
	function d8(e) {
		for (; e != null; e = e.nextSibling) {
			var t = e.nodeType;
			if (t === 1 || t === 3) break;
			if (t === 8) {
				if ((t = e.data) === "$" || t === "$!" || t === "$?" || t === "$~" || t === "&" || t === "F!" || t === "F") break;
				if (t === "/$" || t === "/&") return null;
			}
		}
		return e;
	}
	var f8 = null;
	function p8(e) {
		e = e.nextSibling;
		for (var t = 0; e;) {
			if (e.nodeType === 8) {
				var n = e.data;
				if (n === "/$" || n === "/&") {
					if (t === 0) return d8(e.nextSibling);
					t--;
				} else n !== "$" && n !== "$!" && n !== "$?" && n !== "$~" && n !== "&" || t++;
			}
			e = e.nextSibling;
		}
		return null;
	}
	function m8(e) {
		e = e.previousSibling;
		for (var t = 0; e;) {
			if (e.nodeType === 8) {
				var n = e.data;
				if (n === "$" || n === "$!" || n === "$?" || n === "$~" || n === "&") {
					if (t === 0) return e;
					t--;
				} else n !== "/$" && n !== "/&" || t++;
			}
			e = e.previousSibling;
		}
		return null;
	}
	function h8(e, t, n) {
		switch (t = h6(n), e) {
			case "html":
				if (!(e = t.documentElement)) throw Error(i(452));
				return e;
			case "head":
				if (!(e = t.head)) throw Error(i(453));
				return e;
			case "body":
				if (!(e = t.body)) throw Error(i(454));
				return e;
			default: throw Error(i(451));
		}
	}
	function g8(e, t, n) {
		for (var r in n) {
			var i = n[r];
			n.hasOwnProperty(r) && i != null && s6(e, t, r, null, u6, i);
		}
		n.dangerouslySetInnerHTML != null && (e.textContent = ""), e.onclick === si && (e.onclick = null), wn(e);
	}
	function _8(e) {
		for (var t = e.attributes; t.length;) e.removeAttributeNode(t[0]);
		wn(e);
	}
	var v8 = /* @__PURE__ */ new Map(), y8 = /* @__PURE__ */ new Set();
	function b8(e) {
		if (typeof e.getRootNode == "function") {
			var t = e.getRootNode();
			if (t.nodeType === 9 || t.nodeType === 11) return t;
		}
		return e.nodeType === 9 ? e : e.ownerDocument;
	}
	var x8 = R.d;
	R.d = {
		f: function() {
			var e = x8.f(), t = C2();
			return e || t;
		},
		r: function(e) {
			var t = En(e);
			t !== null && t.tag === 5 && t.type === "form" ? ph(t) : x8.r(e);
		},
		D: function(e) {
			x8.D(e), C8("dns-prefetch", e, null);
		},
		C: function(e, t) {
			x8.C(e, t), C8("preconnect", e, t);
		},
		L: function(e, t, n) {
			x8.L(e, t, n);
			var r = S8;
			if (r && e && t) {
				var i = "link[rel=\"preload\"][as=\"" + yr(t) + "\"]";
				t === "image" && n && n.imageSrcSet ? (i += "[imagesrcset=\"" + yr(n.imageSrcSet) + "\"]", typeof n.imageSizes == "string" && (i += "[imagesizes=\"" + yr(n.imageSizes) + "\"]")) : i += "[href=\"" + yr(e) + "\"]";
				var a = i;
				switch (t) {
					case "style":
						a = T8(e);
						break;
					case "script": a = nx(e);
				}
				if (!(v8.has(a) || (e = T({
					rel: "preload",
					href: t === "image" && n && n.imageSrcSet ? void 0 : e,
					as: t
				}, n), v8.set(a, e), r.querySelector(i) !== null || t === "style" && r.querySelector(E8(a)) || t === "script" && r.querySelector(rx(a))))) {
					var o = r.createElement("link");
					l6(o, "link", e), t === "style" && (o[Cn] = !0, o.onload = o.onerror = function() {
						rr(o);
					}), nr(o), r.head.appendChild(o);
				}
			}
		},
		m: function(e, t) {
			x8.m(e, t);
			var n = S8;
			if (n && e) {
				var r = t && typeof t.as == "string" ? t.as : "script", i = "link[rel=\"modulepreload\"][as=\"" + yr(r) + "\"][href=\"" + yr(e) + "\"]", a = i;
				switch (r) {
					case "audioworklet":
					case "paintworklet":
					case "serviceworker":
					case "sharedworker":
					case "worker":
					case "script": a = nx(e);
				}
				if (!v8.has(a) && (e = T({
					rel: "modulepreload",
					href: e
				}, t), v8.set(a, e), n.querySelector(i) === null)) {
					switch (r) {
						case "audioworklet":
						case "paintworklet":
						case "serviceworker":
						case "sharedworker":
						case "worker":
						case "script": if (n.querySelector(rx(a))) return;
					}
					r = n.createElement("link"), l6(r, "link", e), nr(r), n.head.appendChild(r);
				}
			}
		},
		X: function(e, t) {
			x8.X(e, t);
			var n = S8;
			if (n && e) {
				var r = tr(n).hoistableScripts, i = nx(e), a = r.get(i);
				a || ((a = n.querySelector(rx(i))) || (e = T({
					src: e,
					async: !0
				}, t), (t = v8.get(i)) && sx(e, t), a = n.createElement("script"), nr(a), l6(a, "link", e), n.head.appendChild(a)), a = {
					type: "script",
					instance: a,
					count: 1,
					state: null
				}, r.set(i, a));
			}
		},
		S: function(e, t, n) {
			x8.S(e, t, n);
			var r = S8;
			if (r && e) {
				var i = tr(r).hoistableStyles, a = T8(e);
				t ||= "default";
				var o = i.get(a);
				if (!o) {
					var s = {
						loading: 0,
						preload: null
					};
					if (o = r.querySelector(E8(a))) s.loading = 5;
					else {
						e = T({
							rel: "stylesheet",
							href: e,
							"data-precedence": t
						}, n), (n = v8.get(a)) && ox(e, n);
						var c = o = r.createElement("link");
						nr(c), l6(c, "link", e), c._p = new Promise(function(e, t) {
							c.onload = e, c.onerror = t;
						}), c.addEventListener("load", function() {
							s.loading |= 1;
						}), c.addEventListener("error", function() {
							s.loading |= 2;
						}), s.loading |= 4, ax(o, t, r);
					}
					o = {
						type: "stylesheet",
						instance: o,
						count: 1,
						state: s
					}, i.set(a, o);
				}
			}
		},
		M: function(e, t) {
			x8.M(e, t);
			var n = S8;
			if (n && e) {
				var r = tr(n).hoistableScripts, i = nx(e), a = r.get(i);
				a || ((a = n.querySelector(rx(i))) || (e = T({
					src: e,
					async: !0,
					type: "module"
				}, t), (t = v8.get(i)) && sx(e, t), a = n.createElement("script"), nr(a), l6(a, "link", e), n.head.appendChild(a)), a = {
					type: "script",
					instance: a,
					count: 1,
					state: null
				}, r.set(i, a));
			}
		}
	};
	var S8 = typeof document > "u" ? null : document;
	function C8(e, t, n) {
		var r = S8;
		if (r && typeof t == "string" && t) {
			var i = yr(t);
			i = "link[rel=\"" + e + "\"][href=\"" + i + "\"]", typeof n == "string" && (i += "[crossorigin=\"" + n + "\"]"), y8.has(i) || (y8.add(i), e = {
				rel: e,
				crossOrigin: n,
				href: t
			}, r.querySelector(i) === null && (t = r.createElement("link"), l6(t, "link", e), nr(t), r.head.appendChild(t)));
		}
	}
	function w8(e, t, n, r) {
		var a = (a = ve.current) ? b8(a) : null;
		if (!a) throw Error(i(446));
		switch (e) {
			case "meta":
			case "title": return null;
			case "style": return typeof n.precedence == "string" && typeof n.href == "string" ? (n = T8(n.href), t = tr(a).hoistableStyles, (r = t.get(n)) || (r = {
				type: "style",
				instance: null,
				count: 0,
				state: null
			}, t.set(n, r)), r) : {
				type: "void",
				instance: null,
				count: 0,
				state: null
			};
			case "link":
				if (n.rel === "stylesheet" && typeof n.href == "string" && typeof n.precedence == "string") {
					e = T8(n.href);
					var o = tr(a).hoistableStyles, s = o.get(e);
					if (s || (a = a.ownerDocument || a, s = {
						type: "stylesheet",
						instance: null,
						count: 0,
						state: {
							loading: 0,
							preload: null
						}
					}, o.set(e, s), (o = a.querySelector(E8(e))) ? o._p || (s.instance = o, s.state.loading = 5) : ((o = v8.get(e)) || (o = {
						rel: "preload",
						as: "style",
						href: n.href,
						crossOrigin: n.crossOrigin,
						integrity: n.integrity,
						media: n.media,
						hrefLang: n.hrefLang,
						referrerPolicy: n.referrerPolicy
					}, v8.set(e, o)), tx(a, e, o, s.state))), t && r === null) throw Error(i(528, ""));
					return s;
				}
				if (t && r !== null) throw Error(i(529, ""));
				return null;
			case "script": return t = n.async, typeof (n = n.src) == "string" && t && typeof t != "function" && typeof t != "symbol" ? (n = nx(n), t = tr(a).hoistableScripts, (r = t.get(n)) || (r = {
				type: "script",
				instance: null,
				count: 0,
				state: null
			}, t.set(n, r)), r) : {
				type: "void",
				instance: null,
				count: 0,
				state: null
			};
			default: throw Error(i(444, e));
		}
	}
	function T8(e) {
		return "href=\"" + yr(e) + "\"";
	}
	function E8(e) {
		return "link[rel=\"stylesheet\"][" + e + "]";
	}
	function ex(e) {
		return T({}, e, {
			"data-precedence": e.precedence,
			precedence: null
		});
	}
	function tx(e, t, n, r) {
		if (t = e.querySelector("link[rel=\"preload\"][as=\"style\"][" + t + "]")) {
			if (!0 !== t[Cn]) {
				r.loading = 1;
				return;
			}
		} else t = e.createElement("link"), t[Cn] = !0, t.onload = t.onerror = rr.bind(null, t), l6(t, "link", n), nr(t), e.head.appendChild(t);
		r.preload = t, t.addEventListener("load", function() {
			return r.loading |= 1;
		}), t.addEventListener("error", function() {
			return r.loading |= 2;
		});
	}
	function nx(e) {
		return "[src=\"" + yr(e) + "\"]";
	}
	function rx(e) {
		return "script[async]" + e;
	}
	function ix(e, t, n) {
		if (t.count++, t.instance === null) switch (t.type) {
			case "style":
				var r = e.querySelector("style[data-href~=\"" + yr(n.href) + "\"]");
				if (r) return t.instance = r, nr(r), r;
				var a = T({}, n, {
					"data-href": n.href,
					"data-precedence": n.precedence,
					href: null,
					precedence: null
				});
				return r = (e.ownerDocument || e).createElement("style"), nr(r), l6(r, "style", a), ax(r, n.precedence, e), t.instance = r;
			case "stylesheet":
				a = T8(n.href);
				var o = e.querySelector(E8(a));
				if (o) return t.state.loading |= 4, t.instance = o, nr(o), o;
				r = ex(n), (a = v8.get(a)) && ox(r, a), o = (e.ownerDocument || e).createElement("link"), nr(o);
				var s = o;
				return s._p = new Promise(function(e, t) {
					s.onload = e, s.onerror = t;
				}), l6(o, "link", r), t.state.loading |= 4, ax(o, n.precedence, e), t.instance = o;
			case "script": return o = nx(n.src), (a = e.querySelector(rx(o))) ? (t.instance = a, nr(a), a) : (r = n, (a = v8.get(o)) && (r = T({}, n), sx(r, a)), e = e.ownerDocument || e, a = e.createElement("script"), nr(a), l6(a, "link", r), e.head.appendChild(a), t.instance = a);
			case "void": return null;
			default: throw Error(i(443, t.type));
		}
		else t.type === "stylesheet" && !(t.state.loading & 4) && (r = t.instance, t.state.loading |= 4, ax(r, n.precedence, e));
		return t.instance;
	}
	function ax(e, t, n) {
		for (var r = n.querySelectorAll("link[rel=\"stylesheet\"][data-precedence],style[data-precedence]"), i = r.length ? r[r.length - 1] : null, a = i, o = 0; o < r.length; o++) {
			var s = r[o];
			if (s.dataset.precedence === t) a = s;
			else if (a !== i) break;
		}
		a ? a.parentNode.insertBefore(e, a.nextSibling) : (t = n.nodeType === 9 ? n.head : n).insertBefore(e, t.firstChild);
	}
	function ox(e, t) {
		e.crossOrigin ??= t.crossOrigin, e.referrerPolicy ??= t.referrerPolicy, e.title ??= t.title;
	}
	function sx(e, t) {
		e.crossOrigin ??= t.crossOrigin, e.referrerPolicy ??= t.referrerPolicy, e.integrity ??= t.integrity;
	}
	var cx = null;
	function lx(e, t, n) {
		if (cx === null) {
			var r = /* @__PURE__ */ new Map(), i = cx = /* @__PURE__ */ new Map();
			i.set(n, r);
		} else i = cx, (r = i.get(n)) || (r = /* @__PURE__ */ new Map(), i.set(n, r));
		if (r.has(e)) return r;
		for (r.set(e, null), n = n.getElementsByTagName(e), i = 0; i < n.length; i++) {
			var a = n[i];
			if (!(a[Sn] || a[hn] || e === "link" && a.getAttribute("rel") === "stylesheet") && a.namespaceURI !== "http://www.w3.org/2000/svg") {
				var o = a.getAttribute(t) || "";
				o = e + o;
				var s = r.get(o);
				s ? s.push(a) : r.set(o, [a]);
			}
		}
		return r;
	}
	function ux(e, t, n) {
		(e = e.ownerDocument || e).head.insertBefore(n, t === "title" ? e.querySelector("head > title") : null);
	}
	function dx(e, t) {
		return e === "img" && t.src != null && t.src !== "" && t.onLoad == null && t.loading !== "lazy";
	}
	function fx(e) {
		return !(e.type === "stylesheet" && !(e.state.loading & 3));
	}
	function px(e) {
		return (e.width || 100) * (e.height || 100) * (typeof devicePixelRatio == "number" ? devicePixelRatio : 1) * .25;
	}
	function mx(e, t) {
		typeof t.decode == "function" && (e.imgCount++, t.complete || (e.imgBytes += px(t), e.suspenseyImages.push(t)), e = yx.bind(e), t.decode().then(e, e));
	}
	function hx(e, t, n, r) {
		if (n.type === "stylesheet" && (typeof r.media != "string" || !1 !== matchMedia(r.media).matches) && !(n.state.loading & 4)) {
			if (n.instance === null) {
				var i = T8(r.href), a = t.querySelector(E8(i));
				if (a) {
					typeof (t = a._p) == "object" && t && typeof t.then == "function" && (e.count++, e = vx.bind(e), t.then(e, e)), n.state.loading |= 4, n.instance = a, nr(a);
					return;
				}
				a = t.ownerDocument || t, r = ex(r), (i = v8.get(i)) && ox(r, i), a = a.createElement("link"), nr(a);
				var o = a;
				o._p = new Promise(function(e, t) {
					o.onload = e, o.onerror = t;
				}), l6(a, "link", r), n.instance = a;
			}
			e.stylesheets === null && (e.stylesheets = /* @__PURE__ */ new Map()), e.stylesheets.set(n, t), (t = n.state.preload) && !(n.state.loading & 3) && (e.count++, n = vx.bind(e), t.addEventListener("load", n), t.addEventListener("error", n));
		}
	}
	var gx = 0;
	function _x(e) {
		if (e.count === 0 && (e.imgCount === 0 || !e.waitingForImages)) {
			if (e.stylesheets) xx(e, e.stylesheets);
			else if (e.unsuspend) {
				var t = e.unsuspend;
				e.unsuspend = null, t();
			}
		}
	}
	function vx() {
		this.count--, _x(this);
	}
	function yx() {
		this.imgCount--, _x(this);
	}
	var bx = null;
	function xx(e, t) {
		e.stylesheets = null, e.unsuspend !== null && (e.count++, bx = /* @__PURE__ */ new Map(), t.forEach(Sx, e), bx = null, vx.call(e));
	}
	function Sx(e, t) {
		if (!(t.state.loading & 4)) {
			var n = bx.get(e);
			if (n) var r = n.get(null);
			else {
				n = /* @__PURE__ */ new Map(), bx.set(e, n);
				for (var i = e.querySelectorAll("link[data-precedence],style[data-precedence]"), a = 0; a < i.length; a++) {
					var o = i[a];
					(o.nodeName === "LINK" || o.getAttribute("media") !== "not all") && (n.set(o.dataset.precedence, o), r = o);
				}
				r && n.set(null, r);
			}
			i = t.instance, o = i.getAttribute("data-precedence"), (a = n.get(o) || r) === r && n.set(null, i), n.set(o, i), this.count++, r = vx.bind(this), i.addEventListener("load", r), i.addEventListener("error", r), a ? a.parentNode.insertBefore(i, a.nextSibling) : (e = e.nodeType === 9 ? e.head : e).insertBefore(i, e.firstChild), t.state.loading |= 4;
		}
	}
	var Cx = {
		$$typeof: M,
		Provider: null,
		Consumer: null,
		_currentValue: fe,
		_currentValue2: fe,
		_threadCount: 0
	};
	function wx(e, t, n, r, i, a, o, s, c) {
		this.tag = 1, this.containerInfo = e, this.pingCache = this.current = this.pendingChildren = null, this.timeoutHandle = -1, this.callbackNode = this.next = this.pendingContext = this.context = this.cancelPendingCommit = null, this.callbackPriority = 0, this.expirationTimes = an(-1), this.entangledLanes = this.shellSuspendCounter = this.errorRecoveryDisabledLanes = this.expiredLanes = this.warmLanes = this.pingedLanes = this.suspendedLanes = this.pendingLanes = 0, this.entanglements = an(0), this.hiddenUpdates = an(null), this.identifierPrefix = r, this.onUncaughtError = i, this.onCaughtError = a, this.onRecoverableError = o, this.pooledCache = null, this.pooledCacheLanes = 0, this.formState = c, this.transitionTypes = null, this.incompleteTransitions = /* @__PURE__ */ new Map();
	}
	function Tx(e, t, n, r, i, a) {
		i = function(e) {
			return e ? e = _c : _c;
		}(i), r.context === null ? r.context = i : r.pendingContext = i, r = ef(t), r.payload = { element: n }, (a = a === void 0 ? null : a) !== null && (r.callback = a), (n = tf(e, r, t)) !== null && (v2(n, e, t), nf(n, e, t));
	}
	function Ex(e, t) {
		if ((e = e.memoizedState) !== null && e.dehydrated !== null) {
			var n = e.retryLane;
			e.retryLane = n !== 0 && n < t ? n : t;
		}
	}
	function e5(e, t) {
		Ex(e, t), (e = e.alternate) && Ex(e, t);
	}
	function t5(e) {
		if (e.tag === 13 || e.tag === 31) {
			var t = mc(e, 67108864);
			t !== null && v2(t, e, 67108864), e5(e, 67108864);
		}
	}
	function n5(e) {
		if (e.tag === 13 || e.tag === 31) {
			var t = h2();
			t = un(t);
			var n = mc(e, t);
			n !== null && v2(n, e, t), e5(e, t);
		}
	}
	var r5 = !0;
	function i5(e, t, n, r) {
		var i = L.T;
		L.T = null;
		var a = R.p;
		try {
			R.p = 2, o5(e, t, n, r);
		} finally {
			R.p = a, L.T = i;
		}
	}
	function a5(e, t, n, r) {
		var i = L.T;
		L.T = null;
		var a = R.p;
		try {
			R.p = 8, o5(e, t, n, r);
		} finally {
			R.p = a, L.T = i;
		}
	}
	function o5(e, t, n, r) {
		if (r5) {
			var i = s5(r);
			if (i === null) T3(e, t, r, c5, n), y5(e, r);
			else if (function(e, t, n, r, i) {
				switch (t) {
					case "focusin": return f5 = b5(f5, e, t, n, r, i), !0;
					case "dragenter": return p5 = b5(p5, e, t, n, r, i), !0;
					case "mouseover": return m5 = b5(m5, e, t, n, r, i), !0;
					case "pointerover":
						var a = i.pointerId;
						return h5.set(a, b5(h5.get(a) || null, e, t, n, r, i)), !0;
					case "gotpointercapture": return a = i.pointerId, g5.set(a, b5(g5.get(a) || null, e, t, n, r, i)), !0;
				}
				return !1;
			}(i, e, t, n, r)) r.stopPropagation();
			else if (y5(e, r), t & 4 && -1 < v5.indexOf(e)) {
				for (; i !== null;) {
					var a = En(i);
					if (a !== null) switch (a.tag) {
						case 3:
							if ((a = a.stateNode).current.memoizedState.isDehydrated) {
								var o = Tt(a.pendingLanes);
								if (o !== 0) {
									var s = a;
									for (s.pendingLanes |= 2, s.entangledLanes |= 2; o;) {
										var c = 1 << 31 - yt(o);
										s.entanglements[1] |= c, o &= ~c;
									}
									s3(a), !(X & 6) && (e2 = st() + 500, c3(0, !1));
								}
							}
							break;
						case 31:
						case 13: (s = mc(a, 2)) !== null && v2(s, a, 2), C2(), e5(a, 2);
					}
					if ((a = s5(r)) === null && T3(e, t, r, c5, n), a === i) break;
					i = a;
				}
				i !== null && r.stopPropagation();
			} else T3(e, t, r, null, n);
		}
	}
	function s5(e) {
		return e = li(e), l5(e);
	}
	var c5 = null;
	function l5(e) {
		if (c5 = null, (e = Tn(e)) !== null) {
			var t = a(e);
			if (t === null) e = null;
			else {
				var n = t.tag;
				if (n === 13) {
					if ((e = o(t)) !== null) return e;
					e = null;
				} else if (n === 31) {
					if ((e = s(t)) !== null) return e;
					e = null;
				} else if (n === 3) {
					if (t.stateNode.current.memoizedState.isDehydrated) return t.tag === 3 ? t.stateNode.containerInfo : null;
					e = null;
				} else t !== e && (e = null);
			}
		}
		return c5 = e, null;
	}
	function u5(e) {
		switch (e) {
			case "beforetoggle":
			case "cancel":
			case "click":
			case "close":
			case "contextmenu":
			case "copy":
			case "cut":
			case "auxclick":
			case "dblclick":
			case "dragend":
			case "dragstart":
			case "drop":
			case "focusin":
			case "focusout":
			case "input":
			case "invalid":
			case "keydown":
			case "keypress":
			case "keyup":
			case "mousedown":
			case "mouseup":
			case "paste":
			case "pause":
			case "play":
			case "pointercancel":
			case "pointerdown":
			case "pointerup":
			case "ratechange":
			case "reset":
			case "seeked":
			case "submit":
			case "toggle":
			case "touchcancel":
			case "touchend":
			case "touchstart":
			case "volumechange":
			case "change":
			case "selectionchange":
			case "textInput":
			case "compositionstart":
			case "compositionend":
			case "compositionupdate":
			case "beforeblur":
			case "afterblur":
			case "beforeinput":
			case "blur":
			case "fullscreenchange":
			case "fullscreenerror":
			case "focus":
			case "hashchange":
			case "popstate":
			case "select":
			case "selectstart": return 2;
			case "drag":
			case "dragenter":
			case "dragexit":
			case "dragleave":
			case "dragover":
			case "mousemove":
			case "mouseout":
			case "mouseover":
			case "pointermove":
			case "pointerout":
			case "pointerover":
			case "resize":
			case "scroll":
			case "touchmove":
			case "wheel":
			case "mouseenter":
			case "mouseleave":
			case "pointerenter":
			case "pointerleave": return 8;
			case "message": switch (ct()) {
				case lt: return 2;
				case ut: return 8;
				case dt:
				case ft: return 32;
				case pt: return 268435456;
				default: return 32;
			}
			default: return 32;
		}
	}
	var d5 = !1, f5 = null, p5 = null, m5 = null, h5 = /* @__PURE__ */ new Map(), g5 = /* @__PURE__ */ new Map(), _5 = [], v5 = "mousedown mouseup touchcancel touchend touchstart auxclick dblclick pointercancel pointerdown pointerup dragend dragstart drop compositionend compositionstart keydown keypress keyup input textInput copy cut paste click change contextmenu reset".split(" ");
	function y5(e, t) {
		switch (e) {
			case "focusin":
			case "focusout":
				f5 = null;
				break;
			case "dragenter":
			case "dragleave":
				p5 = null;
				break;
			case "mouseover":
			case "mouseout":
				m5 = null;
				break;
			case "pointerover":
			case "pointerout":
				h5.delete(t.pointerId);
				break;
			case "gotpointercapture":
			case "lostpointercapture": g5.delete(t.pointerId);
		}
	}
	function b5(e, t, n, r, i, a) {
		return e === null || e.nativeEvent !== a ? (e = {
			blockedOn: t,
			domEventName: n,
			eventSystemFlags: r,
			nativeEvent: a,
			targetContainers: [i]
		}, t !== null && (t = En(t)) !== null && t5(t)) : (e.eventSystemFlags |= r, t = e.targetContainers, i !== null && t.indexOf(i) === -1 && t.push(i)), e;
	}
	function x5(e) {
		var t = Tn(e.target);
		if (t !== null) {
			var n = a(t);
			if (n !== null) {
				if ((t = n.tag) === 13) {
					if ((t = o(n)) !== null) {
						e.blockedOn = t, pn(e.priority, function() {
							n5(n);
						});
						return;
					}
				} else if (t === 31) {
					if ((t = s(n)) !== null) {
						e.blockedOn = t, pn(e.priority, function() {
							n5(n);
						});
						return;
					}
				} else if (t === 3 && n.stateNode.current.memoizedState.isDehydrated) {
					e.blockedOn = n.tag === 3 ? n.stateNode.containerInfo : null;
					return;
				}
			}
		}
		e.blockedOn = null;
	}
	function S5(e) {
		if (e.blockedOn !== null) return !1;
		for (var t = e.targetContainers; 0 < t.length;) {
			var n = s5(e.nativeEvent);
			if (n === null) {
				n = e.nativeEvent;
				var r = new n.constructor(n.type, n);
				ci = r, n.target.dispatchEvent(r), ci = null;
			} else return (t = En(n)) !== null && t5(t), e.blockedOn = n, !1;
			t.shift();
		}
		return !0;
	}
	function C5(e, t, n) {
		S5(e) && n.delete(t);
	}
	function w5() {
		d5 = !1, f5 !== null && S5(f5) && (f5 = null), p5 !== null && S5(p5) && (p5 = null), m5 !== null && S5(m5) && (m5 = null), h5.forEach(C5), g5.forEach(C5);
	}
	function T5(e, n) {
		e.blockedOn === n && (e.blockedOn = null, d5 || (d5 = !0, t.unstable_scheduleCallback(t.unstable_NormalPriority, w5)));
	}
	var E5 = null;
	function e7(e) {
		E5 !== e && (E5 = e, t.unstable_scheduleCallback(t.unstable_NormalPriority, function() {
			E5 === e && (E5 = null);
			for (var t = 0; t < e.length; t += 3) {
				var n = e[t], r = e[t + 1], i = e[t + 2];
				if (typeof r != "function") {
					if (l5(r || n) === null) continue;
					break;
				}
				var a = En(n);
				a !== null && (e.splice(t, 3), t -= 3, dh(a, {
					pending: !0,
					data: i,
					method: n.method,
					action: r
				}, r, i));
			}
		}));
	}
	function t7(e) {
		function t(t) {
			return T5(t, e);
		}
		f5 !== null && T5(f5, e), p5 !== null && T5(p5, e), m5 !== null && T5(m5, e), h5.forEach(t), g5.forEach(t);
		for (var n = 0; n < _5.length; n++) {
			var r = _5[n];
			r.blockedOn === e && (r.blockedOn = null);
		}
		for (; 0 < _5.length && (n = _5[0]).blockedOn === null;) x5(n), n.blockedOn === null && _5.shift();
		if ((n = (e.ownerDocument || e).$$reactFormReplay) != null) for (r = 0; r < n.length; r += 3) {
			var i = n[r], a = n[r + 1], o = i[gn] || null;
			if (typeof a == "function") o || e7(n);
			else if (o) {
				var s = null;
				if (a && a.hasAttribute("formAction")) {
					if (i = a, o = a[gn] || null) s = o.formAction;
					else if (l5(i) !== null) continue;
				} else s = o.action;
				typeof s == "function" ? n[r + 1] = s : (n.splice(r, 3), r -= 3), e7(n);
			}
		}
	}
	function n7() {
		function e(e) {
			e.canIntercept && e.info === "react-transition" && e.intercept({
				handler: function() {
					return new Promise(function(e) {
						return i = e;
					});
				},
				focusReset: "manual",
				scroll: "manual"
			});
		}
		function t() {
			i !== null && (i(), i = null), r || setTimeout(n, 20);
		}
		function n() {
			if (!r && !navigation.transition) {
				var e = navigation.currentEntry;
				e && e.url != null && navigation.navigate(e.url, {
					state: e.getState(),
					info: "react-transition",
					history: "replace"
				});
			}
		}
		if (typeof navigation == "object") {
			var r = !1, i = null;
			return navigation.addEventListener("navigate", e), navigation.addEventListener("navigatesuccess", t), navigation.addEventListener("navigateerror", t), setTimeout(n, 100), function() {
				r = !0, navigation.removeEventListener("navigate", e), navigation.removeEventListener("navigatesuccess", t), navigation.removeEventListener("navigateerror", t), i !== null && (i(), i = null);
			};
		}
	}
	function r7(e) {
		this._internalRoot = e;
	}
	function i7(e) {
		this._internalRoot = e;
	}
	i7.prototype.render = r7.prototype.render = function(e) {
		var t = this._internalRoot;
		if (t === null) throw Error(i(409));
		Tx(t.current, h2(), e, t, null, null);
	}, i7.prototype.unmount = r7.prototype.unmount = function() {
		var e = this._internalRoot;
		if (e !== null) {
			this._internalRoot = null;
			var t = e.containerInfo;
			Tx(e.current, 2, null, e, null, null), C2(), t[_n] = null;
		}
	}, i7.prototype.unstable_scheduleHydration = function(e) {
		if (e) {
			var t = fn();
			e = {
				blockedOn: null,
				target: e,
				priority: t
			};
			for (var n = 0; n < _5.length && t !== 0 && t < _5[n].priority; n++);
			_5.splice(n, 0, e), n === 0 && x5(e);
		}
	};
	var a7 = n.version;
	if (a7 !== "19.3.1") throw Error(i(527, a7, "19.3.1"));
	R.findDOMNode = function(e) {
		var t = e._reactInternals;
		if (t === void 0) throw typeof e.render == "function" ? Error(i(188)) : (e = Object.keys(e).join(","), Error(i(268, e)));
		return e = function(e) {
			var t = e.alternate;
			if (!t) {
				if ((t = a(e)) === null) throw Error(i(188));
				return t === e ? e : null;
			}
			for (var n = e, r = t;;) {
				var o = n.return;
				if (o === null) break;
				var s = o.alternate;
				if (s === null) {
					if ((r = o.return) !== null) {
						n = r;
						continue;
					}
					break;
				}
				if (o.child === s.child) {
					for (s = o.child; s;) {
						if (s === n) return c(o), e;
						if (s === r) return c(o), t;
						s = s.sibling;
					}
					throw Error(i(188));
				}
				if (n.return !== r.return) n = o, r = s;
				else {
					for (var l = !1, u = o.child; u;) {
						if (u === n) {
							l = !0, n = o, r = s;
							break;
						}
						if (u === r) {
							l = !0, r = o, n = s;
							break;
						}
						u = u.sibling;
					}
					if (!l) {
						for (u = s.child; u;) {
							if (u === n) {
								l = !0, n = s, r = o;
								break;
							}
							if (u === r) {
								l = !0, r = s, n = o;
								break;
							}
							u = u.sibling;
						}
						if (!l) throw Error(i(189));
					}
				}
				if (n.alternate !== r) throw Error(i(190));
			}
			if (n.tag !== 3) throw Error(i(188));
			return n.stateNode.current === n ? e : t;
		}(t), e = e === null ? null : l(e), e = e === null ? null : e.stateNode;
	};
	var o7 = {
		bundleType: 0,
		version: "19.3.1",
		rendererPackageName: "react-dom",
		currentDispatcherRef: L,
		reconcilerVersion: "19.3.1"
	};
	if (typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ < "u") {
		var s7 = __REACT_DEVTOOLS_GLOBAL_HOOK__;
		if (!s7.isDisabled && s7.supportsFiber) try {
			gt = s7.inject(o7), _t = s7;
		} catch {}
	}
	e.createRoot = function(e, t) {
		if (!e || e.nodeType !== 1 && e.nodeType !== 9 && e.nodeType !== 11) throw Error(i(299));
		var n = !1, r = "", a = sg, o = cg, s = lg;
		return t != null && (!0 === t.unstable_strictMode && (n = !0), t.identifierPrefix !== void 0 && (r = t.identifierPrefix), t.onUncaughtError !== void 0 && (a = t.onUncaughtError), t.onCaughtError !== void 0 && (o = t.onCaughtError), t.onRecoverableError !== void 0 && (s = t.onRecoverableError)), t = function(e, t, n, r, i, a, o, s, c, l, u, d) {
			return e = new wx(e, t, n, o, c, l, u, d, s), t = 1, !0 === a && (t |= 24), a = yc(3, null, null, t), e.current = a, a.stateNode = e, t = vu(), t.refCount++, e.pooledCache = t, t.refCount++, a.memoizedState = {
				element: r,
				isDehydrated: n,
				cache: t
			}, Td(a), e;
		}(e, 1, !1, null, null, n, r, null, a, o, s, n7), e[_n] = t.current, C3(e), new r7(t);
	};
})), 
// node_modules/react-dom/client.js
n = /* @__PURE__ */ e(((e, t) => {
	function n() {
		if (typeof __REACT_DEVTOOLS_GLOBAL_HOOK__ < "u" && typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE == "function") try {
			__REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE(n);
		} catch (e) {
			console.error(e);
		}
	}
	n(), t.exports = h();
}));
// node_modules/@floating-ui/utils/dist/floating-ui.utils.dom.mjs
function _() {
	return typeof window < "u";
}
function v(e) {
	return b(e) ? (e.nodeName || "").toLowerCase() : "#document";
}
function y(e) {
	var t;
	return (e == null || (t = e.ownerDocument) == null ? void 0 : t.defaultView) || window;
}
function b(e) {
	return _() ? e instanceof Node || e instanceof y(e).Node : !1;
}
function x(e) {
	return _() ? e instanceof Element || e instanceof y(e).Element : !1;
}
function S(e) {
	return _() ? e instanceof HTMLElement || e instanceof y(e).HTMLElement : !1;
}
function C(e) {
	return !_() || typeof ShadowRoot > "u" ? !1 : e instanceof ShadowRoot || e instanceof y(e).ShadowRoot;
}
function w(e) {
	return /^(html|body|#document)$/.test(v(e));
}
function T(e) {
	return y(e).getComputedStyle(e);
}
function E(e) {
	if (v(e) === "html") return e;
	let t = e.assignedSlot || e.parentNode || C(e) && e.host || ((b(e) ? e.ownerDocument : e.document) || window.document)?.documentElement;
	return C(t) ? t.host : t;
}
// node_modules/@base-ui/utils/safeReact.mjs
var D = /* @__PURE__ */ t(u(), 1), O = { ...D }, 
// node_modules/@base-ui/utils/useRefWithInit.mjs
k = {};
function A(e, t) {
	let n = D.useRef(k);
	return n.current === k && (n.current = e(t)), n;
}
// node_modules/@base-ui/utils/useStableCallback.mjs
var r = O.useInsertionEffect, j = r && r !== O.useLayoutEffect ? r : (e) => e();
function M(e) {
	let t = A(N).current;
	return t.next = e, j(t.effect), t.trampoline;
}
function N() {
	let e = {
		next: void 0,
		callback: te,
		trampoline: (...t) => e.callback?.(...t),
		effect: () => {
			e.callback = e.next;
		}
	};
	return e;
}
function te() {}
var P = typeof document < "u" ? D.useLayoutEffect : () => {};
// node_modules/@base-ui/utils/mergeObjects.mjs
function ne(e, t) {
	if (e && !t) return e;
	if (!e && t) return t;
	if (e || t) return {
		...e,
		...t
	};
}
// node_modules/@base-ui/react/merge-props/mergeProps.mjs
var F = {};
function I(e, t, n, r, i) {
	if (!n && !r && !i && !e) return re(t);
	let a = re(e);
	return t && (a = ie(a, t)), n && (a = ie(a, n)), r && (a = ie(a, r)), i && (a = ie(a, i)), a;
}
function re(e) {
	if (oe(e)) return { ...e(F) };
	let t = { ...e };
	for (let e in t) {
		let n = t[e];
		ae(e, n) && (t[e] = se(n));
	}
	return t;
}
function ie(e, t) {
	return oe(t) ? t(e) : function(e, t) {
		if (!t) return e;
		for (let n in t) {
			let r = t[n];
			switch (n) {
				case "style":
					e[n] = ne(e.style, r);
					break;
				case "className":
					e[n] = le(e.className, r);
					break;
				default: e[n] = ae(n, r) ? se(r, e[n]) : r;
			}
		}
		return e;
	}(e, t);
}
function ae(e, t) {
	if (!e.startsWith("on")) return !1;
	let n = e.charCodeAt(2);
	return n >= 65 && n <= 90 && (typeof t == "function" || t === void 0);
}
function oe(e) {
	return typeof e == "function";
}
function se(e, t) {
	return e ? (...n) => {
		let r = n[0], i = typeof r == "object" && r && "nativeEvent" in r ? ce(r) : null, a = e(...n);
		return t && !i?.baseUIHandlerPrevented && t(...n), a;
	} : t;
}
function ce(e) {
	return e.preventBaseUIHandler = () => {
		e.baseUIHandlerPrevented = !0;
	}, e;
}
function le(e, t) {
	return t ? e ? t + " " + e : t : e;
}
var ue = (
// node_modules/@base-ui/utils/formatErrorMessage.mjs
function(e, t) {
	return function(n, ...r) {
		let i = new URL(e);
		return i.searchParams.set("code", n.toString()), r.forEach((e) => i.searchParams.append("args[]", e)), `${t} error #${n}; visit ${i} for the full message.`;
	};
})("https://base-ui.com/production-error", "Base UI"), 
// node_modules/@base-ui/react/internals/composite/root/CompositeRootContext.mjs
de = /*#__PURE__*/ D.createContext(void 0);
function L(e) {
	let t = D.useContext(de);
	if (t === void 0 && !e) throw Error(ue(16));
	return t;
}
var { userAgent: R, platform: fe, maxTouchPoints: pe } = typeof navigator > "u" ? {
	userAgent: "",
	platform: "",
	maxTouchPoints: 0
} : {
	userAgent: navigator.userAgent,
	platform: navigator.platform ?? "",
	maxTouchPoints: navigator.maxTouchPoints ?? 0
}, me = R.toLowerCase();
fe.toLowerCase();
// node_modules/@base-ui/utils/platform/env.mjs
var he = /jsdom|happydom/.test(me);
// node_modules/@base-ui/utils/owner.mjs
function z(e) {
	return e?.ownerDocument || document;
}
// node_modules/@base-ui/utils/shadowDom.mjs
function B(e) {
	let t;
	if (x(e)) {
		let n = e.getRootNode();
		t = C(n) ? n : z(e);
	} else t = e;
	let n = t.activeElement;
	for (; n?.shadowRoot?.activeElement != null;) n = n.shadowRoot.activeElement;
	return n;
}
function ge(e, t) {
	if (!e || !t) return !1;
	let n = t.getRootNode?.();
	if (e.contains(t)) return !0;
	if (n && C(n)) {
		let n = t;
		for (; n;) {
			if (e === n) return !0;
			n = n.parentNode || n.host;
		}
	}
	return !1;
}
function _e(e) {
	return "composedPath" in e ? e.composedPath()[0] ?? e.target : e.target;
}
function ve(e) {
	return e.target === e.currentTarget || (
	// node_modules/@base-ui/react/utils/popups/element.mjs
	function(e, t) {
		return t == null ? !1 : "composedPath" in e ? e.composedPath().includes(t) : e.target != null && ge(t, e.target);
	})(e.nativeEvent, e.currentTarget);
}
// node_modules/@base-ui/react/utils/dispatchClickWithModifiers.mjs
function ye(e, t, { detail: n = 0, pointerType: r = "" } = {}) {
	e.dispatchEvent(new (y(e)).PointerEvent("click", {
		bubbles: !0,
		cancelable: !0,
		composed: !0,
		detail: n,
		pointerType: r,
		shiftKey: t.shiftKey,
		ctrlKey: t.ctrlKey,
		altKey: t.altKey,
		metaKey: t.metaKey
	}));
}
// node_modules/@base-ui/react/internals/use-button/useButton.mjs
function be(e = {}) {
	let { disabled: t = !1, focusableWhenDisabled: n, tabIndex: r = 0, native: i = !0, composite: a } = e, o = D.useRef(null), s = L(!0), c = a ?? s !== void 0, { props: l } = (
	// node_modules/@base-ui/react/utils/useFocusableWhenDisabled.mjs
	function(e) {
		let { focusableWhenDisabled: t, disabled: n, composite: r = !1, disabledKeys: i = "all", tabIndex: a = 0, isNativeButton: o } = e, s = r && t !== !1, c = r && t === !1;
		return { props: D.useMemo(() => {
			let e = { onKeyDown(e) {
				n && t && e.key !== "Tab" && (i === "all" || e.key === " " || e.key === "Enter") && ve(e) && e.preventDefault();
			} };
			return r || (e.tabIndex = a, !o && n && (e.tabIndex = t ? a : -1)), (o && (t || s) || !o && n) && (e["aria-disabled"] = n), o && (!t || c) && (e.disabled = n), e;
		}, [
			r,
			n,
			i,
			t,
			s,
			c,
			o,
			a
		]) };
	})({
		focusableWhenDisabled: n,
		disabledKeys: e.disabledKeys,
		disabled: t,
		composite: c,
		tabIndex: r,
		isNativeButton: i
	}), u = D.useCallback(() => {
		let e = o.current;
		xe(e) && c && t && l.disabled === void 0 && e.disabled && (e.disabled = !1);
	}, [
		t,
		l.disabled,
		c
	]);
	return P(u, [u]), {
		getButtonProps: D.useCallback((e = {}) => {
			let { onClick: n, onMouseDown: r, onKeyUp: a, onKeyDown: o, onPointerDown: s, ...u } = e;
			return I({
				onClick(e) {
					t ? ve(e) && e.preventDefault() : n?.(e);
				},
				onMouseDown(e) {
					t || r?.(e);
				},
				onKeyDown(e) {
					if (t || (ce(e), o?.(e), e.baseUIHandlerPrevented)) return;
					let n = e.target === e.currentTarget, r = e.currentTarget, a = xe(r), s = !i && S(r) && r.tagName === "A" && !!r.href, l = e.key === "Enter", u = e.key === " ", d = r.getAttribute("role"), f = d?.startsWith("menuitem") || d === "option" || d === "gridcell";
					if (n && c && u) {
						if (e.defaultPrevented && f) return;
						e.preventDefault(), (!i || a) && (e.preventBaseUIHandler(), ye(r, e));
					} else i || !n || s || !u && !l ? n && s && u && e.preventDefault() : e.defaultPrevented || (e.preventDefault(), l && (e.preventBaseUIHandler(), ye(r, e)));
				},
				onKeyUp(e) {
					t || (ce(e), a?.(e), e.target === e.currentTarget && i && c && xe(e.currentTarget) && e.key === " " ? e.preventDefault() : e.baseUIHandlerPrevented || e.target !== e.currentTarget || i || c || e.defaultPrevented || e.key !== " " || (e.preventBaseUIHandler(), ye(e.currentTarget, e)));
				},
				onPointerDown(e) {
					t ? ve(e) && e.preventDefault() : s?.(e);
				}
			}, i ? { type: "button" } : { role: "button" }, l, u);
		}, [
			t,
			l,
			c,
			i
		]),
		buttonRef: M((e) => {
			o.current = e, u();
		})
	};
}
function xe(e) {
	return S(e) && e.tagName === "BUTTON";
}
// node_modules/@base-ui/utils/useMergedRefs.mjs
function Se(e, t, n, r) {
	let i = A(Ce).current;
	return (i.refs[0] !== e || i.refs[1] !== t || i.refs[2] !== n || i.refs[3] !== r) && we(i, [
		e,
		t,
		n,
		r
	]), i.callback;
}
function Ce() {
	return {
		callback: null,
		cleanup: null,
		refs: []
	};
}
function we(e, t) {
	e.refs = t, e.callback = t.every((e) => e == null) ? null : (n) => {
		if (e.cleanup &&= (e.cleanup(), null), n != null) {
			let r = Array(t.length).fill(null);
			for (let e = 0; e < t.length; e += 1) {
				let i = t[e];
				if (typeof i == "function") {
					let t = i(n);
					typeof t == "function" && (r[e] = t);
				} else typeof i == "object" && i && (i.current = n);
			}
			e.cleanup = () => {
				for (let e = 0; e < t.length; e += 1) {
					let n = t[e];
					if (typeof n == "function") {
						let t = r[e];
						typeof t == "function" ? t() : n(null);
					} else typeof n == "object" && n && (n.current = null);
				}
			};
		}
	};
}
// node_modules/@base-ui/utils/reactVersion.mjs
var Te = parseInt(D.version, 10);
function Ee(e) {
	return Te >= e;
}
// node_modules/@base-ui/utils/getReactElementRef.mjs
function et(e) {
	if (!/*#__PURE__*/ D.isValidElement(e)) return null;
	let t = e.props;
	return (Ee(19) ? t?.ref : e.ref) ?? null;
}
// node_modules/@base-ui/utils/empty.mjs
function V() {}
var tt = Object.freeze([]), nt = Object.freeze({});
// node_modules/@base-ui/react/internals/useRenderElement.mjs
function rt(e, t, n = {}) {
	var r;
	let { ref: i, props: a } = n, o = n.state ?? nt, s = typeof document < "u";
	if (n.enabled === !1) return s && Se(null, null), null;
	let c = at(t.render), l = (
	// node_modules/@base-ui/react/utils/resolveClassName.mjs
	function(e, t) {
		return typeof e == "function" ? e(t) : e;
	})(t.className, o), u = (
	// node_modules/@base-ui/react/utils/resolveStyle.mjs
	function(e, t) {
		return typeof e == "function" ? e(t) : e;
	})(t.style, o), d = (
	// node_modules/@base-ui/react/internals/getStateAttributesProps.mjs
	function(e, t) {
		let n = {};
		for (let r in e) {
			let i = e[r];
			if (t?.hasOwnProperty(r)) {
				let e = t[r](i);
				e != null && Object.assign(n, e);
			} else i && (n[`data-${r.toLowerCase()}`] = i === !0 ? "" : i.toString());
		}
		return n;
	})(o, n.stateAttributesMapping), f = a ? {
		...d,
		...(r = a, Array.isArray(r) ? function(e) {
			if (e.length === 0) return F;
			if (e.length === 1) return re(e[0]);
			let t = re(e[0]);
			for (let n = 1; n < e.length; n += 1) t = ie(t, e[n]);
			return t;
		}(r) : I(void 0, r))
	} : d;
	return s && (f.ref = Array.isArray(i) ? function(e) {
		let t = A(Ce).current;
		return function(e, t) {
			return e.refs.length !== t.length || e.refs.some((e, n) => e !== t[n]);
		}(t, e) && we(t, e), t.callback;
	}([
		f.ref,
		et(c),
		...i
	]) : Se(f.ref, et(c), i)), l !== void 0 && (f.className = le(f.className, l)), u !== void 0 && (f.style = ne(f.style, u)), function(e, t, n, r) {
		if (t) {
			if (typeof t == "function") return t(n, r);
			let e = I(n, t.props);
			return e.ref = n.ref, /*#__PURE__*/ D.cloneElement(t, e);
		}
		return e === "button" ? /*#__PURE__*/ D.createElement("button", {
			type: "button",
			...n,
			key: n.key
		}) : e === "img" ? /*#__PURE__*/ D.createElement("img", {
			alt: "",
			...n,
			key: n.key
		}) : /*#__PURE__*/ D.createElement(e, n);
	}(e, c, f, o);
}
var it = Symbol.for("react.lazy");
function at(e) {
	if (e?.$$typeof !== it) return e;
	let t;
	return D.Children.forEach(e, (e) => {
		t ??= e;
	}), /*#__PURE__*/ D.isValidElement(t) ? t : e;
}
// node_modules/@base-ui/react/button/Button.mjs
var H = /*#__PURE__*/ D.forwardRef(function(e, t) {
	let { render: n, className: r, disabled: i = !1, focusableWhenDisabled: a = !1, nativeButton: o = !0, style: s, ...c } = e, { getButtonProps: l, buttonRef: u } = be({
		disabled: i,
		focusableWhenDisabled: a,
		native: o
	});
	return rt("button", e, {
		state: { disabled: i },
		ref: [t, u],
		props: [c, l]
	});
}), 
// node_modules/clsx/dist/clsx.mjs
ot = /* @__PURE__ */ t(m(), 1), st = n();
function ct(e) {
	var t, n, r = "";
	if (typeof e == "string" || typeof e == "number") r += e;
	else if (typeof e == "object") {
		if (Array.isArray(e)) {
			var i = e.length;
			for (t = 0; t < i; t++) e[t] && (n = ct(e[t])) && (r && (r += " "), r += n);
		} else for (n in e) e[n] && (r && (r += " "), r += n);
	}
	return r;
}
// node_modules/class-variance-authority/dist/index.mjs
var lt = (e) => typeof e == "boolean" ? `${e}` : e === 0 ? "0" : e, ut = function() {
	for (var e, t, n = 0, r = "", i = arguments.length; n < i; n++) (e = arguments[n]) && (t = ct(e)) && (r && (r += " "), r += t);
	return r;
}, dt = (e, t) => (n) => {
	if (t?.variants == null) return ut(e, n?.class, n?.className);
	let { variants: r, defaultVariants: i } = t, a = Object.keys(r).map((e) => {
		let t = n?.[e], a = i?.[e];
		if (t === null) return null;
		let o = lt(t) || lt(a);
		return r[e][o];
	}), o = n && Object.entries(n).reduce((e, t) => {
		let [n, r] = t;
		return r === void 0 || (e[n] = r), e;
	}, {});
	return ut(e, a, t?.compoundVariants?.reduce((e, t) => {
		let { class: n, className: r, ...a } = t;
		return Object.entries(a).every((e) => {
			let [t, n] = e;
			return Array.isArray(n) ? n.includes({
				...i,
				...o
			}[t]) : {
				...i,
				...o
			}[t] === n;
		}) ? [
			...e,
			n,
			r
		] : e;
	}, []), n?.class, n?.className);
}, 
// node_modules/cn/dist/tables.js
ft = 48, pt = (e, t = 0) => {
	let n = new Int32Array(e.length);
	for (let r = 0; r < e.length; r++) n[r] = e.charCodeAt(r) - ft - t;
	return n;
}, mt = (e) => {
	let t = new Int32Array(e.length + 1);
	for (let n = 0; n < e.length; n++) t[n + 1] = t[n] + e[n];
	return t;
}, ht = (e) => {
	let t = new Int32Array(e.length), n = 0;
	for (let r = 0; r < e.length; r++) {
		let i = e.charCodeAt(r) - ft;
		n += i >>> 1 ^ -(i & 1), t[r] = n;
	}
	return t;
}, gt = [], _t = mt(pt("E0500002005282000000002000150000020021820000011200000003022202000300004200120000200420001200021200301200010400162000010000220021010:2192001200220012000220012000200200200400010200040000000000400200108200110100000022010313000162002000020020012020080213000228200000000082000000000120002000120020020040101020300130001001010")), vt = mt(pt(":11111111211111119311546544411119731869:671397415686432441111111111161114151214313433415:78311132233313187211117221449443411141111151152226611131111112212518142224214215421421542142424242516171151615616347111111111197911327451111111111111111111113134714133513411111311111111111111111111112444411111342312715245411117:3")), yt = (() => {
	let e = _t.length - 1, t = new Int32Array(e);
	for (let n = e - 1; n >= 0; n--) {
		let e = 1, r = n + 1;
		for (let i = _t[n]; i < _t[n + 1]; i++) e += t[r], r += t[r];
		t[n] = e;
	}
	let n = new Int32Array(_t[e]), r = 0;
	for (let i = 0; i < e; i++) {
		let e = i + 1;
		for (let a = _t[i]; a < _t[i + 1]; a++) n[r++] = e, e += t[e];
	}
	return n;
})(), bt = pt("02000000000000900<=0?000B000F00F00ŏI0J0LNPRTVX0000]_a00000000000000000000000rst0000000zŏ00000000000ŏ0000000ŏ00000000000000000000000000000000000000000000000000000000000000Ë000000000000000000000Þ000000000000000000ð0000000ø0ùúûüýþÿĀāĂăĄąĆ000000000000000000000000000000000000000000ħ0ĨĪ00000000000000000000ļĽ00000Ŭ000000", 1), xt = mt(pt("123333359346463635126536711576")), St = pt("93203242332583253248325D>E?F@03263243255B:032523853:0325B:8GA032542H<C=12727B:0328432553;D>E?3257D>032585:0325B:;0328B:032"), Ct = pt("012113445661666666789111:5;;;;;;;;444;;;:62999<1161=62>>?61:21@ABCD4446996:64E:::;:?::64:F114GHHIHHHHIHH1HH1HH1HHHHHH::EEJ4444::EE4444441691;644444114244444:;K6666555555555555555999666664444444444444444444444226?6:66644L9M?D:111::::6DE199"), wt = ht("020200202020020020020020020020200200200200200200200002020202001003040106000200200200200200200200200200200200200200200200200200200200200200200200200200200200020020020020020020002020200202002002002002002002002002002020002002020020200220200200200200200200200200200200020020020000200020002000200200200020020020002000200200200020020202002020202000200200020022000200200020020002002000200220002002000200W0Z00020020002002020002002000200g0j0002002000200200020020002002000200200020020002000200002000002002002002002000200020000200002002002002002002002020020020200200200200200200200200202020020020020020020020020002002002020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020020002002002002002002000200200200200200200200200200020202020002000200020002002002002000020200200"), Tt = (() => {
	let e = (/* @__PURE__ */ new Int32Array(319)).fill(-1), t = ht("02422242:222222242224222242442222222422222244442242226224222426222422442462222422622222222626222462242622422622422424242422222222422222222242422222222222222222622442224222222222222224424442262222222222222222222226224222424242422224422422422222"), n = ht("02222222222222222222202222222222222222222222221422222222222222222222222222222222222Y\\222222222222222222222222222222222222222222222222222222222222222222222222222222222222222222222222221422222222222222222222222222222222222222Ŀł222222222222222222");
	for (let r = 0; r < t.length; r++) e[t[r]] = n[r];
	return e;
})(), Et = "container |break-after- all auto avoid avoid-page column left page right|break-before- all auto avoid avoid-page column left page right|break-inside-a uto void void-column void-page|box-decoration- clone slice|box- border content| contents flow-root hidden table table-caption table-cell table-column table-column-group table-footer-group table-header-group table-row table-row-group| not-sr-only sr-only|float- end left none right start|clear- both end left none right start|isolat e ion-auto|overflow- auto clip hidden scroll visible|overflow-x- auto clip hidden scroll visible|overflow-y- auto clip hidden scroll visible|overscroll- auto contain none|overscroll-x- auto contain none|overscroll-y- auto contain none| absolute fixed relative static sticky| collapse invisible visible|justify- around baseline between center center-safe end end-safe evenly normal start stretch|justify-items- center center-safe end end-safe normal start stretch|justify-self- auto center center-safe end end-safe start stretch|items- baseline baseline-last center center-safe end end-safe start stretch|self- auto baseline baseline-last center center-safe end end-safe start stretch|place-content- around baseline between center center-safe end end-safe evenly start stretch|place-items- baseline center center-safe end end-safe start stretch|place-self- auto center center-safe end end-safe start stretch| antialiased subpixel-antialiased| italic not-italic|normal-nums |ordinal |slashed-zero | lining-nums oldstyle-nums| proportional-nums tabular-nums| diagonal-fractions stacked-fractions| no-underline overline| capitalize lowercase normal-case uppercase|truncate |whitespace- break-spaces normal nowrap pre pre-line pre-wrap|break- all keep normal words|wrap- anywhere break-word normal|hyphens- auto manual none|mix-blend- color color-burn color-dodge darken difference exclusion hard-light hue lighten luminosity multiply normal overlay plus-darker plus-lighter saturation screen soft-light|table- auto fixed|caption- bottom top|backface- hidden visible|appearance- auto none|scheme- dark light light-dark normal only-dark only-light|field-sizing- content fixed|pointer-events- auto none|resize  -none -x -y|snap- align-none center end start|snap- always normal|snap- both none x y|snap- mandatory proximity|touch- auto manipulation none|touch-pan- left right x|touch-pan- down up y|touch-pinch-zoom |select- all auto none text|forced-color-adjust- auto none| normal size| baseline bottom middle sub super text-bottom text-top top| bounce none ping pulse spin| auto square video| auto fr max min px|none | auto full px| fixed local scroll|clip- border content padding text|origin- border content padding| bottom bottom-left bottom-right center left left-bottom left-top right right-bottom right-top top top-left top-right| no-repeat repeat repeat-round repeat-space repeat-x repeat-y| auto contain cover|blend- color color-burn color-dodge darken difference exclusion hard-light hue lighten luminosity multiply normal overlay saturation screen soft-light|to- b bl br l r t tl tr| auto dvh fit full lh lvh max min px screen svh| dashed dotted double hidden none solid| collapse separate|px |auto |full | content none strict| inline-size size|layout |paint |style | around baseline between center center-safe end end-safe evenly normal start stretch| alias all-scroll auto cell col-resize context-menu copy crosshair default e-resize ew-resize grab grabbing help move n-resize ne-resize nesw-resize no-drop none not-allowed ns-resize nw-resize nwse-resize pointer progress row-resize s-resize se-resize sw-resize text vertical-text w-resize wait zoom-in zoom-out| dashed dotted double solid wavy| auto from-font|reverse |initial | in in-out initial linear out| col col-reverse row row-reverse| nowrap wrap wrap-reverse| auto initial none| black bold extrabold extralight light medium normal semibold thin| condensed expanded extra-condensed extra-expanded normal semi-condensed semi-expanded ultra-condensed ultra-expanded|flow- col col-dense dense row row-dense| none subgrid| auto dvh dvw fit full lh lvh lvw max min px screen svh svw| block flex grid table| auto dvw fit full lvw max min px screen svw| loose none normal px relaxed snug tight|through |item | inside outside| decimal disc none| auto px| clip-border clip-content clip-fill clip-padding clip-stroke clip-view no-clip| add exclude intersect subtract| alpha luminance match|origin- border content fill padding stroke view|type- alpha luminance| circle ellipse| closest-corner closest-side farthest-corner farthest-side|at- bottom bottom-left bottom-right center left left-bottom left-top right right-bottom right-top top top-left top-right| dvh fit full lh lvh max min none px screen svh| auto dvh dvw fit full lh lvh lvw max min none px screen svh svw| dvw fit full lvw max min none px screen svw| auto dvh dvw fit full lvh lvw max min none prose px svh svw| auto dvh dvw fit full lvh lvw max min none px screen svh svw| contain cover fill none scale-down| first last none| distant dramatic midrange near none normal|inset | full none|3d | auto smooth|gutter- auto both stable| auto none thin| inner none| auto dvh dvw fit full lvh lvw max min px svh svw|base | center end justify left right start| clip ellipsis| balance nowrap pretty wrap| normal tight tighter wide wider widest| cpu gpu none| 3d flat| all colors none opacity shadow transform| discrete normal| full px| auto dvh dvw fit full lvh lvw max min px screen svh svw| auto contents scroll transform".split("|").map((e) => {
	let t = e.split(" "), n = t.shift();
	for (let e = 0; e < t.length; e++) t[e] = n + t[e];
	return t;
}), en = ht("0000000000000000000000000000000000000000000000000000000000000262242:6@200000006:240B428:4422400002046044222426220026642642462026224222824220022400000000\\00N222422242222222224062242222222422226264222422222222222222442804222422222222222222222222220<4<0204260002444020204224422"), tn = ht("ɠ222222222222222222222222222222222222222222222222222222222222˕4222226>6ʰ22ʷʺʷʺʷ42ʴ2ʓ22>621422ɶ222ɹɼɷɺɷɺ22ɱ42222ɨ2ɧ26622ɘɓ244ƸƵ222]d24242ǖǓƚÄȫ2263ȨȥȨ2222222ǣ222222222222222222ǂƽ2ƾƵ2222222422222ƜƑ22222222222222222222144Ŧţ22Ţş222222222222222222222ĸ2ı68ĦģĦɡŰ4Ġ«®ĝ822ĔđĔ2ē2222622"), nn = ht("02222222222222222222222222222222222222222222222222222222222222222202021422222222CF2200GJ021042222WZ222IL0ad2c10h2222U00X202[^2w0000120zy|}22:22z22222222222G000qOVI00000{2<40000@00000G¦§000ª00000000000000021K¬«00®000000000000000000000222HGH_1¸222½2¾2222ÇÊ000­°2±"), rn = /* @__PURE__ */ new Int32Array(987), an = /* @__PURE__ */ new Int32Array(987), on = /* @__PURE__ */ new Int32Array(987), sn = "", cn = /* @__PURE__ */ new Int32Array(1022);
{
	let e = /* @__PURE__ */ new Map(), t = 0, n = 0;
	for (let r = 0; r < en.length; r++) for (let i of Et[nn[r]]) {
		let a = e.get(i);
		a === void 0 && (a = t++, e.set(i, a), cn[a * 2] = sn.length, cn[a * 2 + 1] = i.length, sn += i), rn[n] = en[r], an[n] = tn[r], on[n] = a, n++;
	}
}
var ln = ht("0b2N:222@R>F@286¦2@H2D266226FB22B2>BD\\6N22222Z222D222p"), un = mt(pt("1::24444432:442:44:44>222222:44:4421322511111311111114")), dn = ht("24A;33N=C@H4A;33N=C@<27;83:;8393NQ:3NQʰ222ˉºŴŽ2R2=18cƴÅŇ=cĞÛC1ƈǝȈ:ħ25=11D3A@4=<1;1DEr25;11B3?<6;:371BCn9@7=<8192>2E121@9@EHE@9>2T25511<398454131<=V25511<398454131<=ƧNž2Đå242L222290000f22500ɛ000ǘ222"), fn = pt("ĳ"), pn = pt(""), mn = pt("1"), hn = {
	GROUP_COUNT: 384,
	customValidatorNames: gt,
	edgeStart: _t,
	labelStart: vt,
	labelText: "@containerabcdefghinlmoprstunderlineviawzccentlignnimatespectuto-colsrowsaglorightnessckdrop-sisbcontrastfiltergrayscalehue-rotateinvertopacityslurrightnessaturateepia-coniclinearpositionradialsizeockurrderttom-belrstxyespacing-xyaretoursorlnt-umnsendspantartainentrasteividerop-shadowurationcorationlay-xyasendillexontromlter-featuresstretchapr-xyayscaleidow-colsrowsue-rotatedentlinesetvert-beringsxyeshadoweiadingftnest-clamp-imageabein-lrstxyskx--b-coniclpositionrsizet-x-y-fromto-fromto-inearfromto-fromto-adialfromto-fromtofromtofromtofromtoblockhinlinew-screenesblockhinlinewbjectpacityrutlinederigin-offsetbelrstxyesrspective-originaceholderioghtng-offsettateundedw-xyz-belrstlreseslr-endspantartaturatecepiahizekewpace-taleroll-xyz-barmpbelrstxyesbelrstxyes-thumbrackadowrink-xyxyartrokeabextora-shadowpckingnsformitionlate-xyz-offsetill-changeoom",
	edgeTarget: yt,
	nodeGroup: bt,
	nodeVlist: Tt,
	vlistPat: xt,
	vlistOps: St,
	vlistRef: Ct,
	vlistGroup: wt,
	litAnchor: rn,
	litGroup: an,
	litPool: on,
	poolOffsets: cn,
	poolText: sn,
	adjGid: ln,
	adjStart: un,
	adjTgt: dn,
	patGid: fn,
	patTgt: pn,
	postfixLookupGroups: mn,
	orderSensitiveModifiers: "* ** after backdrop before details-content file first-letter first-line marker placeholder selection"
}, 
// node_modules/cn/dist/engine.js
gn = "line" in /* @__PURE__ */ Error(), _n = -1, vn = -1, yn = (e, t, n) => {
	let r = 0x811c9dc5;
	for (let i = t; i < n; i++) r = Math.imul(r ^ e.charCodeAt(i), 16777619);
	return r;
}, bn = (e, t, n) => {
	let r = n - t, i = Math.imul(r, 0x9e3779b1) ^ e.charCodeAt(t);
	if (r > 3) {
		let a = r >> 2, o = r >> 1;
		i = Math.imul(i ^ e.charCodeAt(t + 1) << 8 ^ e.charCodeAt(t + 2) << 16 ^ e.charCodeAt(t + a), 0x85ebca6b), i = Math.imul(i ^ e.charCodeAt(t + o) << 8 ^ e.charCodeAt(t + o + a) << 16 ^ e.charCodeAt(n - 3), 0xc2b2ae35), i ^= e.charCodeAt(n - 2) << 8 ^ e.charCodeAt(n - 1) << 16;
		for (let r = t + 3, a = n - 4; r < t + 8 && r < a; r++, a--) i = Math.imul(i ^ e.charCodeAt(r) ^ e.charCodeAt(a) << 8, 16777619);
	}
	return i ^ i >>> 15;
}, xn = (e, t, n = {}) => {
	let { GROUP_COUNT: r, edgeStart: i, labelStart: a, labelText: o, edgeTarget: s, nodeGroup: c, nodeVlist: l, vlistPat: u, vlistOps: d, vlistRef: f, vlistGroup: p, litAnchor: m, litGroup: h, litPool: g, poolOffsets: _, poolText: v, adjGid: y, adjStart: b, adjTgt: x, patGid: S, patTgt: C, postfixLookupGroups: w, customValidatorNames: T, orderSensitiveModifiers: E } = e, D = new Int32Array(r).fill(-1);
	for (let e = 0; e < y.length; e++) D[y[e]] = e;
	let O = 0;
	for (let e = 0; e + 1 < b.length; e++) {
		let t = b[e + 1] - b[e];
		t > O && (O = t);
	}
	let k = 32;
	for (; k < 2 * (1 + O + S.length);) k <<= 1;
	let A = new Int32Array(f.length + 1);
	for (let e = 0; e < f.length; e++) A[e + 1] = A[e] + u[f[e] + 1] - u[f[e]];
	let ee = new Uint8Array(r);
	for (let e = 0; e < w.length; e++) ee[w[e]] = 1;
	let j = i.length - 1, M = new Uint8Array(j), N = 0, te = !0;
	for (let e = 0; e < m.length; e++) {
		M[m[e]] = 1;
		let t = _[g[e] * 2 + 1];
		t > N && (N = t);
		let n = v.charCodeAt(_[g[e] * 2]);
		(n === 91 || n === 40) && (te = !1);
	}
	let P = 1;
	for (; P < m.length * 2;) P <<= 1;
	let ne = new Int32Array(P).fill(-1);
	for (let e = 0; e < m.length; e++) {
		let t = _[g[e] * 2], n = (yn(v, t, t + _[g[e] * 2 + 1]) ^ Math.imul(m[e], 0x9e3779b1) | 0) & P - 1;
		for (; ne[n] !== -1;) n = n + 1 & P - 1;
		ne[n] = e;
	}
	let F = (e, t, n, r) => {
		let i = (yn(t, n, r) ^ Math.imul(e, 0x9e3779b1) | 0) & P - 1, a = r - n;
		for (;;) {
			let r = ne[i];
			if (r === -1) return -1;
			if (m[r] === e && _[g[r] * 2 + 1] === a) {
				let e = _[g[r] * 2], i = !0;
				for (let r = 0; r < a; r++) if (v.charCodeAt(e + r) !== t.charCodeAt(n + r)) {
					i = !1;
					break;
				}
				if (i) return h[r];
			}
			i = i + 1 & P - 1;
		}
	}, I = n.cacheSize ?? 8192, re = n.prefix ?? e.prefix ?? "", ie = re === "" ? "" : re + ":", ae = ie.length, oe = (T ?? []).map((e) => {
		let n = t && t[e];
		if (!n) throw Error("cn: missing validator " + e);
		return n;
	}), se = /\d+(%|px|r?em|[sdl]?v([hwib]|min|max)|pt|pc|in|cm|mm|cap|ch|ex|r?lh|cq(w|h|i|b|min|max))|\b(calc|min|max|clamp)\(.+\)|^0$/, ce = /^(rgba?|hsla?|hwb|(ok)?(lab|lch)|color-mix)\(.+\)$/, le = /^(inset_)?-?((\d+)?\.?(\d+)[a-z]+|0)_-?((\d+)?\.?(\d+)[a-z]+|0)/, ue = /^(url|image|image-set|cross-fade|element|(repeating-)?(linear|radial|conic)-gradient)\(.+\)$/, de = 0, L = -1, R = -1, fe = -1, pe = -1, me = (e) => e >= 97 && e <= 122 || e >= 65 && e <= 90 || e >= 48 && e <= 57 || e === 95, he = (e) => /\s/.test(String.fromCharCode(e)), z = (e, t, n) => {
		if (de = 0, L = -1, n - t < 3) return;
		let r = e.charCodeAt(t), i = e.charCodeAt(n - 1);
		if (r === 91 && i === 93) de = 1;
		else if (r === 40 && i === 41) de = 2;
		else return;
		fe = t + 1, pe = n - 1;
		let a = t + 1;
		if (me(e.charCodeAt(a))) {
			for (a++; a < n - 1;) {
				let t = e.charCodeAt(a);
				if (!me(t) && t !== 45) break;
				a++;
			}
			a < n - 2 && e.charCodeAt(a) === 58 && (L = t + 1, R = a, fe = a + 1);
		}
	}, B = (e, t, n, r) => {
		if (n - t !== r.length) return !1;
		for (let n = 0; n < r.length; n++) if (e.charCodeAt(t + n) !== r.charCodeAt(n)) return !1;
		return !0;
	}, ge = /^\d+(?:\.\d+)?\/\d+(?:\.\d+)?$/, _e = /^(\d+(\.\d+)?)?(xs|sm|md|lg|xl)$/, ve = (e) => !!e && !Number.isNaN(Number(e)), ye = (e, t, n) => {
		if (n - t < 11 || !B(e, t, t + 10, "@container")) return !1;
		if (e.charCodeAt(t + 10) === 47) return n - t >= 12;
		let r = e.charCodeAt(t + 11);
		return r === 115 && n - t >= 17 && B(e, t + 10, t + 16, "-size/") || r === 110 && n - t >= 19 && B(e, t + 10, t + 18, "-normal/");
	}, be = [
		1,
		1,
		1,
		1,
		1,
		1,
		1,
		1,
		2,
		2,
		2,
		2,
		2,
		2,
		2
	], xe = "length|number|number weight|family-name|position percentage|length size bg-size|image url|shadow|length|family-name|position percentage|length size bg-size|image url|shadow|number weight".split("|").map((e) => e.split(" ")), Se = [
		2,
		3,
		1,
		0,
		0,
		0,
		4,
		5,
		0,
		0,
		0,
		0,
		0,
		1,
		1
	], Ce = (e, t, n, r) => {
		if (e >= 10) {
			if (e >= 25) return oe[e - 25](t.slice(n, r));
			let i = e - 10;
			if (de !== be[i]) return !1;
			if (L >= 0) {
				for (let e of xe[i]) if (B(t, L, R, e)) return !0;
				return !1;
			}
			switch (Se[i]) {
				case 0: return !1;
				case 1: return !0;
				case 2: {
					let e = t.slice(fe, pe);
					return se.test(e) && !ce.test(e);
				}
				case 3: return ve(t.slice(fe, pe));
				case 4: return ue.test(t.slice(fe, pe));
				default: return le.test(t.slice(fe, pe));
			}
		}
		switch (e) {
			case 0: return !0;
			case 1: return de === 0;
			case 2: return de === 1;
			case 3: return de === 2;
			case 4: return ge.test(t.slice(n, r));
			case 5: return ve(t.slice(n, r));
			case 6: {
				let e = t.slice(n, r);
				return !!e && Number.isInteger(Number(e));
			}
			case 7: return r > n && t.charCodeAt(r - 1) === 37 && ve(t.slice(n, r - 1));
			case 8: return _e.test(t.slice(n, r));
			default: return ye(t, n, r);
		}
	}, we = new Set(typeof E == "string" ? E.split(" ") : E), Te = (e, t, n, r, i, a) => {
		let o = yn(t, n, r) ^ (i ? 0x9e3779b9 : 0), s = e.get(o);
		if (s !== void 0) e: for (let e = 0; e < s.length; e++) {
			let a = s[e];
			if (a.imp === i && a.k.length === r - n) {
				for (let e = 0; e < a.k.length; e++) if (a.k.charCodeAt(e) !== t.charCodeAt(n + e)) continue e;
				return a.id;
			}
		}
		else e.set(o, s = []);
		let c = t.slice(n, r), l = a(c);
		return s.push({
			k: c,
			imp: i,
			id: l
		}), l;
	}, Ee = /* @__PURE__ */ new Map(), et = /* @__PURE__ */ new Map(), V = 2, tt = (e, t) => {
		let n = [], r = 0, i = 0, a = 0;
		for (let t = 0; t < e.length; t++) {
			let o = e.charCodeAt(t);
			r === 0 && i === 0 && o === 58 ? (n.push(e.slice(a, t)), a = t + 1) : o === 91 ? r++ : o === 93 ? r-- : o === 40 ? i++ : o === 41 && i--;
		}
		n.push(e.slice(a));
		let o = n[0];
		if (n.length > 1) {
			let e = [], t = [];
			for (let r of n) r.charCodeAt(0) === 91 || we.has(r) ? (t.length && (e.push(...t.sort()), t = []), e.push(r)) : t.push(r);
			t.length && e.push(...t.sort()), o = e.join(":");
		}
		let s = t ? o + " !" : o, c = et.get(s);
		return c === void 0 && et.set(s, c = V++), c;
	}, nt = /* @__PURE__ */ new Map(), rt = r, it = r + 4096, at = () => rt++, H = 8192, ot = new Int32Array(H), st = Array(H).fill(null), ct = new Int32Array(H), lt = new Int32Array(H), ut = new Uint8Array(H), dt = 0, ft = (e, t, n, r, i, a, o, s) => {
		let c = e;
		if (st[e] !== null) {
			if (st[e | 1] === null) c = e | 1;
			else if (!(dt++ & 3)) c = e | dt >> 2 & 1;
			else return;
		}
		st[c] = t.slice(n, r), ot[c] = i, ct[c] = a, lt[c] = o, ut[c] = s;
	}, pt = () => st.fill(null), mt = 256, ht = [
		new Int32Array(mt),
		new Int32Array(mt),
		new Int32Array(mt),
		new Int32Array(mt)
	], [gt, _t, vt, yt] = ht, bt = new Uint8Array(mt), xt = new Uint8Array(mt), St = () => {
		mt *= 2, ht = ht.map((e) => {
			let t = new Int32Array(mt);
			return t.set(e), t;
		}), [gt, _t, vt, yt] = ht;
		let e = new Uint8Array(mt);
		e.set(bt), bt = e, xt = new Uint8Array(mt);
	}, Ct = 64, wt = new Int32Array(Ct), Tt = new Int32Array(Ct), Et = new Int32Array(r), en = 2048, tn = 21, nn = new Float64Array(en), rn = new Int32Array(en), an = 0, on = (e, t) => {
		if (e === 0 && t < r) return Et[t] === an ? 1 : (Et[t] = an, 0);
		let n = e * 2097152 + t + 1, i = Math.imul(n, 0x9e3779b1) >>> tn;
		for (; rn[i] === an;) {
			if (nn[i] === n) return 1;
			i = i + 1 & en - 1;
		}
		return nn[i] = n, rn[i] = an, 0;
	}, sn = (e, t, n, r, i) => {
		if (n - t >= 2 && e.charCodeAt(t) === 91 && e.charCodeAt(n - 1) === 93) {
			let r = -1;
			for (let i = t + 1; i < n - 1; i++) if (e.charCodeAt(i) === 58) {
				r = i;
				break;
			}
			return r === -1 || r === t + 1 ? _n : Te(nt, e, t + 1, r, 0, at);
		}
		if (r >= 0 && c[r] >= 0) return c[r];
		for (let t = i - 1; t >= 0; t--) {
			let r = Tt[t];
			if (r > n) continue;
			let i = wt[t], a = n - r;
			if (M[i] === 1 && a > 0 && a <= N) {
				let t = e.charCodeAt(r);
				if (te === !1 || t !== 91 && t !== 40) {
					let t = F(i, e, r, n);
					if (t >= 0) return t;
				}
			}
			let o = l[i];
			if (o < 0) continue;
			let s = f[o], c = u[s], m = u[s + 1];
			if (c === m) continue;
			z(e, r, n);
			let h = A[o] - c;
			for (let t = c; t < m; t++) if (Ce(d[t], e, r, n)) return p[h + t];
		}
		return _n;
	}, cn = (e) => {
		let t = e.length, n = 0, c = 0, u = !1;
		(V > 4096 || Ee.size > 4096) && (Ee = /* @__PURE__ */ new Map(), et = /* @__PURE__ */ new Map(), V = 2, pt()), rt > it && (nt = /* @__PURE__ */ new Map(), rt = r, pt());
		let d = 0;
		for (; d < t;) {
			let f = e.charCodeAt(d);
			if (f === 32 || f >= 9 && f <= 13 || f >= 160 && he(f)) {
				f !== 32 && (u = !0), d++;
				continue;
			}
			let p = d, m = 0;
			for (; d < t;) {
				if ((f = e.charCodeAt(d)) <= 32) {
					if (f === 32) break;
					if (f >= 9 && f <= 13) {
						u = !0;
						break;
					}
				} else if (f >= 160 && he(f)) {
					u = !0;
					break;
				}
				m = Math.imul(m ^ f, 16777619), d++;
			}
			let h = d, g = h - p;
			n === mt && St();
			let _ = n++;
			gt[_] = p, _t[_] = h, c += g, m ^= Math.imul(g, 0x9e3779b1);
			let v = m ^ m >>> 15, y = v & 8190;
			{
				let t = -1;
				if (ot[y] === v && st[y] !== null && st[y].length === g ? t = y : ot[y | 1] === v && st[y | 1] !== null && st[y | 1].length === g && (t = y | 1), t >= 0) {
					let n = st[t], r = !0;
					for (let t = 0; t < g; t++) if (n.charCodeAt(t) !== e.charCodeAt(p + t)) {
						r = !1;
						break;
					}
					if (r) {
						vt[_] = ct[t], yt[_] = lt[t], bt[_] = ut[t];
						continue;
					}
				}
			}
			let b = p;
			if (ae !== 0) {
				if (h - p <= ae || !e.startsWith(ie, p)) {
					vt[_] = _n, ft(y, e, p, h, v, _n, 0, 0);
					continue;
				}
				b = p + ae;
			}
			let x = 0, S = 0, C = -1, w = -1;
			for (let t = b; t < h; t++) {
				let n = e.charCodeAt(t);
				if (x === 0 && S === 0) {
					if (n === 58) {
						C = t;
						continue;
					}
					if (n === 47) {
						w = t;
						continue;
					}
				}
				n === 91 ? x++ : n === 93 ? x-- : n === 40 ? S++ : n === 41 && S--;
			}
			let T = C >= b ? C + 1 : b, E = T, D = h, O = !1, k = 0;
			D > E && e.charCodeAt(D - 1) === 33 ? (O = !0, D--) : D > E && e.charCodeAt(E) === 33 && (O = !0, E++, k = 1);
			let A = -1;
			w > T && (A = w + k) >= D && (A = -1);
			let j = E;
			D - E > 1 && e.charCodeAt(E) === 45 && (j = E + 1);
			let N = 0, te = 0, P = 0, ne = -1, F = 0;
			(l[0] >= 0 || M[0] === 1) && (wt[0] = 0, Tt[0] = j, F = 1);
			let I = vn, re = 0;
			for (let t = j; t < D; t++) if (t === A && (I = te < P ? vn : N, re = F), N !== vn) {
				let n = e.charCodeAt(t), r = -1;
				if (te < P) o.charCodeAt(te) === n ? ++te === P && (r = N = ne) : N = vn;
				else {
					let e = i[N], t = i[N + 1], c = vn;
					for (let i = e; i < t; i++) {
						let e = a[i];
						if (o.charCodeAt(e) === n) {
							a[i + 1] - e === 1 ? r = c = s[i] : (te = e + 1, P = a[i + 1], ne = s[i], c = N);
							break;
						}
					}
					N = c;
				}
				if (r >= 0 && (l[r] >= 0 || M[r] === 1) && t + 1 < D && e.charCodeAt(t + 1) === 45) {
					if (F === Ct) {
						Ct *= 2;
						let e = new Int32Array(Ct);
						e.set(wt), wt = e;
						let t = new Int32Array(Ct);
						t.set(Tt), Tt = t;
					}
					wt[F] = r, Tt[F] = t + 2, F++;
				}
			}
			A === D && (I = te < P ? vn : N, re = F);
			let oe = te < P ? vn : N, se, ce = !1;
			if (A >= 0) {
				if (ce = !0, (se = sn(e, E, A, I, re)) !== _n && se < r && ee[se]) {
					let t = sn(e, E, D, oe, F);
					t !== _n && t !== se && (se = t, ce = !1);
				} else se === _n && (se = sn(e, E, D, oe, F), ce = !1);
			} else se = sn(e, E, D, oe, F);
			let le = 0, ue = 0;
			se === _n ? vt[_] = _n : (ue = +!!ce, le = b >= C ? +!!O : Te(Ee, e, b, C, +!!O, (e) => tt(e, O)), vt[_] = se, bt[_] = ue, yt[_] = le), ft(y, e, p, h, v, se, le, ue);
		}
		if (n === 0) return "";
		if (n === 1) return gt[0] === 0 && _t[0] === t ? e : e.slice(gt[0], _t[0]);
		if (n * k > en) {
			for (; n * k > en;) en <<= 1, tn--;
			nn = new Float64Array(en), rn = new Int32Array(en);
		}
		if (V >= 2097152 || rt >= 2097152) throw Error("cn: too many distinct classes in one merge");
		(an = an + 1 | 0) == 0 && (Et.fill(0), rn.fill(0), an = 1);
		let f = !1;
		for (let e = n - 1; e >= 0; e--) {
			let t = vt[e];
			if (t === _n) {
				xt[e] = 1;
				continue;
			}
			let n = yt[e];
			if (on(n, t) === 1) xt[e] = 0, f = !0;
			else if (xt[e] = 1, t < r) {
				let r = D[t];
				if (r >= 0) for (let e = b[r]; e < b[r + 1]; e++) on(n, x[e]);
				if (bt[e] & 1) for (let e = 0; e < S.length; e++) S[e] === t && on(n, C[e]);
			}
		}
		if (!f && !u && t === c + n - 1) return e;
		let p = "", m = 0;
		for (; m < n;) {
			if (!xt[m]) {
				m++;
				continue;
			}
			let t = gt[m], r = _t[m], i = m + 1;
			for (; i < n && xt[i] && gt[i] === r + 1 && e.charCodeAt(r) === 32;) r = _t[i], i++;
			p.length > 0 && (p += " "), p += e.slice(t, r), m = i;
		}
		return p;
	}, ln = 16384, un = new Int32Array(ln * 2), dn = 0, fn = 1, pn = Object.create(null), mn = Object.create(null), hn = /* @__PURE__ */ new Map(), xn = /* @__PURE__ */ new Map(), Sn = 0, Cn = 0, Tn = () => {
		dn ^= ln, fn = fn + 1 | 0, Cn = 0;
	}, En = (e) => {
		let t = pn[e];
		if (t !== void 0) return t;
		let n = bn(e, 0, e.length), r = (n & 16383) + dn, i = un[r] === (n ^ fn) || un[r ^ ln] === (n ^ fn - 1);
		return i && (t = mn[e]) !== void 0 ? pn[e] = t : (t = cn(e), i ? (pn[e] = t, ++Sn > I && (Sn = 0, mn = pn, pn = Object.create(null), Tn())) : (un[r] = n ^ fn, ++Cn > ln && Tn())), t;
	}, er = (e) => {
		let t = hn.get(e);
		if (t !== void 0) return t;
		let n = bn(e, 0, e.length), r = (n & 16383) + dn, i = un[r] === (n ^ fn) || un[r ^ ln] === (n ^ fn - 1);
		return i && (t = xn.get(e)) !== void 0 ? hn.set(e, t) : (t = cn(e), i ? (hn.set(e, t), ++Sn > I && (Sn = 0, xn = hn, hn = /* @__PURE__ */ new Map(), Tn())) : (un[r] = n ^ fn, ++Cn > ln && Tn())), t;
	}, tr = (e) => {
		let t = bn(e, 0, e.length), n = (t & 16383) + dn;
		return un[n] === (t ^ fn) || un[n ^ ln] === (t ^ fn - 1) || (un[n] = t ^ fn, ++Cn > ln && Tn(), !1);
	}, nr = I === 0 ? cn : gn ? (e) => {
		let t = hn.get(e);
		return t === void 0 ? er(e) : t;
	} : En;
	return {
		merge: function() {
			return arguments.length === 1 && typeof arguments[0] == "string" ? nr(arguments[0]) : nr(wn.apply(null, arguments));
		},
		mergeString: nr,
		seenBefore: I === 0 ? () => !1 : tr,
		mergeUncached: cn
	};
}, Sn = (e, t) => {
	if (!e) return "";
	if (typeof e == "string") return e;
	let n = "";
	if (typeof e.length == "number" && (!t || Array.isArray(e))) {
		for (let r = 0; r < e.length; r++) {
			let i = e[r];
			if (!i) continue;
			let a = typeof i == "string" ? i : Sn(i, t);
			a && (n && (n += " "), n += a);
		}
		return n;
	}
	if (t) {
		if (typeof e == "number") return "" + e;
		if (typeof e == "object") for (let t in e) e[t] && (n && (n += " "), n += t);
	}
	return n;
}, Cn = (e, t) => {
	let n = "";
	for (let r = 0; r < e.length; r++) {
		let i = e[r];
		if (!i) continue;
		let a = typeof i == "string" ? i : Sn(i, t);
		a && (n && (n += " "), n += a);
	}
	return n;
}, wn = function() {
	return Cn(arguments, !1);
}, Tn = 256, En = 16, er = 1024, tr = 4096, nr = (e, t) => {
	let n = t === void 0 ? () => !0 : t.seenBefore, r = t === void 0 ? e : t.mergeUncached, i = /* @__PURE__ */ new Map(), a = /* @__PURE__ */ new Map(), o = 0, s = null, c = null, l = [], u = [], d = 0, f = (t, n, r) => {
		c === null && (c = Array(tr).fill(""), l = Array(tr).fill(""), u = Array(tr).fill(""));
		let i = bn(t, 0, t.length) & 4094;
		if (c[i] === t && l[i] === n) return u[i];
		if (c[i | 1] === t && l[i | 1] === n) return u[i | 1];
		let a = e(r ? n + " " + t : t), o = c[i] === "" ? i : i | (c[i | 1] === "" ? 1 : d++ & 1);
		return c[o] = t, l[o] = n, u[o] = a, a;
	}, p = (e, t, n, r) => {
		let i = 0;
		if (t) {
			if (t !== e.a0) return !1;
			i = 1;
		}
		if (n) {
			if (n !== (i === 0 ? e.a0 : e.a1)) return !1;
			i++;
		}
		if (r) {
			if (r !== (i === 0 ? e.a0 : i === 1 ? e.a1 : e.a2)) return !1;
			i++;
		}
		return i === e.t;
	}, m = (e, t) => {
		let n = e.a, r = 0;
		for (let e = 0; e < t.length; e++) {
			let i = t[e];
			if (i) {
				if (i !== n[r]) return !1;
				r++;
			}
		}
		return r === e.t;
	}, h = (t, c) => {
		let l = t.length, u = s === null ? null : s.n;
		if (!c) {
			if (u !== null && m(u, t)) return s = u, u.r;
			if (s !== null && s !== u && m(s, t)) return s.r;
		}
		let d = "", p = -1, h = 0, g = !1;
		for (let e = 0; e < l; e++) {
			let n = t[e];
			if (n) {
				if (typeof n != "string") {
					if (!(n = t[e] = Sn(n, !0))) continue;
					g = !0;
				}
				p < 0 && (d = n, p = e), h++;
			}
		}
		if (h === 0) return "";
		if (h === 1) return e(d);
		if (g) {
			if (u !== null && m(u, t)) return s = u, u.r;
			if (s !== null && s !== u && m(s, t)) return s.r;
		}
		let _ = i.get(d);
		_ === void 0 && (_ = a.get(d)) !== void 0 && i.set(d, _);
		let v = null;
		if (_ !== void 0) {
			if (_.skip > 0) {
				_.skip--, s = null;
				let e = d;
				for (let n = p + 1; n < l; n++) {
					let r = t[n];
					r && (e += " " + r);
				}
				return f(e, "", !1);
			}
			let e = _.e;
			e: for (let n = 0; n < e.length; n++) {
				let r = e[n];
				if (r.t !== h) continue;
				let i = r.a, a = 1;
				for (let e = p + 1; e < l; e++) {
					let n = t[e];
					if (n && n !== i[a++]) continue e;
				}
				v = r;
				break;
			}
			v !== null && (_.miss = 0);
		}
		if (v === null) {
			let s = d, c = [d];
			for (let e = p + 1; e < l; e++) {
				let n = t[e];
				n && (s += " " + n, c.push(n));
			}
			if (!n(s)) return r(s);
			v = {
				r: e(s),
				t: c.length,
				a0: c[0],
				a1: c[1],
				a2: c[2] ?? "",
				a: c,
				n: null
			}, _ === void 0 ? i.set(d, _ = {
				e: [],
				miss: 0,
				skip: 0,
				at: 0
			}) : ++_.miss > En && (_.miss = En, _.skip = er, _.e.length = 0, _.at = 0);
			let u = _.e;
			u.length < Tn ? u.push(v) : (u[_.at] = v, _.at = _.at + 1 & 255), ++o > 1e3 && (o = 0, a = i, i = /* @__PURE__ */ new Map());
		}
		return s !== null && s !== v && (s.n = v), s = v, v.r;
	};
	return function(t, n, r) {
		let a = arguments.length;
		if ((a | 1) == 3) {
			let e = s;
			if (e !== null) {
				let i = e.n;
				if (i !== null && p(i, t, n, r)) return s = i, i.r;
				if (e !== i && p(e, t, n, r)) return e.r;
			}
			if (a === 2 && typeof n == "string" && n !== "") {
				let e = i.get(t);
				if (e !== void 0 && e.skip > 0) return e.skip--, s = null, f(n, t, !0);
			}
			return h([
				t,
				n,
				r
			], !0);
		}
		if (a === 1) return typeof t == "string" ? e(t) : Array.isArray(t) ? h(t.slice(), !1) : e(Sn(t, !0));
		let o = s;
		if (o !== null) {
			let e = o.n;
			if (e !== null) {
				let t = e.a, n = 0, r = !0;
				for (let e = 0; e < a; e++) {
					let i = arguments[e];
					if (i) {
						if (i !== t[n]) {
							r = !1;
							break;
						}
						n++;
					}
				}
				if (r && n === e.t) return s = e, e.r;
			}
			if (o !== e) {
				let e = o.a, t = 0, n = !0;
				for (let r = 0; r < a; r++) {
					let i = arguments[r];
					if (i) {
						if (i !== e[t]) {
							n = !1;
							break;
						}
						t++;
					}
				}
				if (n && t === o.t) return o.r;
			}
		}
		let c = [];
		for (let e = 0; e < a; e++) c.push(arguments[e]);
		return h(c, !0);
	};
}, 
// node_modules/cn/dist/index.js
rr = /* @__PURE__ */ xn(hn), ir = /* @__PURE__ */ nr(rr.mergeString, rr);
rr.merge;
// node_modules/react/cjs/react-jsx-runtime.production.js
var ar = /* @__PURE__ */ e(((e) => {
	var t = Symbol.for("react.transitional.element");
	function n(e, n, r) {
		var i = null;
		if (r !== void 0 && (i = "" + r), n.key !== void 0 && (i = "" + n.key), "key" in n) for (var a in r = {}, n) a !== "key" && (r[a] = n[a]);
		else r = n;
		return n = r.ref, {
			$$typeof: t,
			type: e,
			key: i,
			ref: n === void 0 ? null : n,
			props: r
		};
	}
	e.Fragment = Symbol.for("react.fragment"), e.jsx = n, e.jsxs = n;
})), 
// src/components/ui/button.tsx
U = (/* @__PURE__ */ e(((e, t) => {
	t.exports = ar();
})))(), or = dt("group/button inline-flex shrink-0 items-center justify-center rounded-4xl border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4", {
	variants: {
		variant: {
			default: "bg-primary text-primary-foreground hover:bg-primary/80",
			outline: "border-border bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:bg-transparent dark:hover:bg-input/30",
			secondary: "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
			ghost: "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
			destructive: "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
			link: "text-primary underline-offset-4 hover:underline"
		},
		size: {
			default: "h-9 gap-1.5 px-3 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5",
			xs: "h-6 gap-1 px-2.5 text-xs has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3",
			sm: "h-8 gap-1 px-3 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
			lg: "h-10 gap-1.5 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
			icon: "size-9",
			"icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
			"icon-sm": "size-8",
			"icon-lg": "size-10"
		}
	},
	defaultVariants: {
		variant: "default",
		size: "default"
	}
});
function sr({ className: e, variant: t = "default", size: n = "default", ...r }) {
	return /* @__PURE__ */ U.jsx(H, {
		"data-slot": "button",
		className: ir(or({
			variant: t,
			size: n,
			className: e
		})),
		...r
	});
}
// node_modules/@base-ui/utils/useControlled.mjs
function cr({ controlled: e, default: t, name: n, state: r = "value" }) {
	let { current: i } = D.useRef(e !== void 0), [a, o] = D.useState(() => t);
	return [i && e !== void 0 ? e : a, D.useCallback((e) => {
		i || o(e);
	}, [])];
}
// node_modules/@base-ui/utils/clamp.mjs
function lr(e, t = -(2 ** 53 - 1), n = 2 ** 53 - 1) {
	return Math.max(t, Math.min(e, n));
}
// node_modules/@base-ui/utils/areArraysEqual.mjs
function W(e, t, n = Object.is) {
	let { length: r } = e;
	if (r !== t.length) return !1;
	for (let i = 0; i < r; i += 1) if (!n(e[i], t[i])) return !1;
	return !0;
}
// node_modules/@base-ui/react/internals/createBaseUIEventDetails.mjs
function ur(e, t, n, r) {
	let i = !1, a = !1, o = r ?? nt;
	return {
		reason: e,
		event: t ?? new Event("base-ui"),
		cancel() {
			i = !0;
		},
		allowPropagation() {
			a = !0;
		},
		get isCanceled() {
			return i;
		},
		get isPropagationAllowed() {
			return a;
		},
		trigger: n,
		...o
	};
}
function dr(e, t, n) {
	let r = n ?? nt;
	return {
		reason: e,
		event: t ?? new Event("base-ui"),
		...r
	};
}
// node_modules/@base-ui/react/internals/useValueChanged.mjs
function fr(e, t) {
	let n = D.useRef(e), r = M(t);
	P(() => {
		n.current !== e && r(n.current), n.current = e;
	}, [e, r]);
}
// node_modules/@base-ui/utils/useForcedRerendering.mjs
function pr() {
	return D.useReducer(mr, 0)[1];
}
function mr(e) {
	return e + 1;
}
// node_modules/@base-ui/utils/useId.mjs
var hr = 0;
function gr(e, t = "base-ui") {
	let n = D.useRef(void 0), r = pr(), i = e ?? n.current;
	return D.useEffect(() => {
		n.current ?? (hr += 1, n.current = `${t}-${hr}`, e ?? r());
	}, [
		e,
		t,
		r
	]), i;
}
var _r = O.useId;
// node_modules/@base-ui/react/internals/useBaseUiId.mjs
function vr(e) {
	return function(e, t) {
		if (_r !== void 0) {
			let n = _r();
			return e ?? `${t}-${n}`;
		}
		return gr(e, t);
	}(e, "base-ui");
}
// node_modules/@base-ui/react/internals/composite/list/CompositeListContext.mjs
var yr = /*#__PURE__*/ D.createContext({
	register: V,
	unregister: V,
	subscribeMapChange: () => V,
	guessIndex: () => -1
}), 
// node_modules/@base-ui/react/internals/composite/list/CompositeListModel.mjs
br = class {
	dirty = !0;
	#e = null;
	#t = null;
	#n = null;
	#r = null;
	#i = 0;
	#a = null;
	#o = tt;
	constructor(e) {
		this.elementsRef = e.elementsRef, this.labelsRef = e.labelsRef, this.onMapChange = e.onMapChange, this.requestFlush = e.requestFlush;
	}
	get context() {
		return this.#e ??= {
			register: (e, t) => {
				this.#t ??= /* @__PURE__ */ new Map();
				let n = this.#t.get(e);
				this.#t.set(e, n && n.setIndex !== t.setIndex ? function(e, t) {
					let n = {
						...t,
						setIndex(n) {
							Sr(e) && e.setIndex(n), t.index === null && t.setIndex(n);
						}
					};
					return xr.add(n), n;
				}(n, t) : t), this.#l();
			},
			unregister: (e) => {
				this.#t?.delete(e) && this.#l();
			},
			subscribeMapChange: (e) => {
				this.#n ??= /* @__PURE__ */ new Set();
				let t = this.#n;
				return t.add(e), () => {
					t.delete(e);
				};
			},
			guessIndex: () => {
				let e = this.#i;
				return this.#i += 1, e;
			}
		}, this.#e;
	}
	setRefs(e, t) {
		(this.elementsRef !== e || this.labelsRef !== t) && (this.#d(), this.elementsRef = e, this.labelsRef = t, e.current.length = 0, t && (t.current.length = 0), this.dirty = !0);
	}
	flush() {
		if (this.dirty = !1, !this.#t?.size) {
			this.#s();
			return;
		}
		let e = this.#r, [t, n] = function(e) {
			let t = [], n = [];
			e.forEach((e, r) => {
				if (!r.isConnected) return;
				let i = e.index, a = {
					index: i ?? -1,
					element: r,
					registration: e
				};
				i === null ? n.push(a) : i >= 0 && t.push(a);
			}), n.sort((e, t) => wr(e.element, t.element));
			let r = n.map((e) => e.element);
			if (t.length === 0) return n.forEach((e, t) => {
				e.index = t;
			}), [n, r];
			let i = new Set(t.map((e) => e.index)), a = 0;
			return n.forEach((e) => {
				for (; i.has(a);) a += 1;
				e.index = a, t.push(e), a += 1;
			}), t.sort((e, t) => e.index - t.index), [t, r];
		}(this.#t);
		this.#r = t, this.#u(t), function(e, t) {
			return e.length === t.length && e.every((e, n) => e === t[n]);
		}(this.#o, n) || this.#f(n), e && function(e, t) {
			return e.length === t.length && t.every((t, n) => {
				let r = e[n];
				return t.index === r.index && t.element === r.element && t.registration.index === r.registration.index && t.registration.metadata === r.registration.metadata;
			});
		}(e, t) || (t.forEach((e) => {
			Sr(e.registration) && e.registration.setIndex(e.index);
		}), this.#c(t));
	}
	dispose() {
		this.#p(), this.#d(), this.#r = null, this.dirty = !0;
	}
	#s() {
		this.#i = 0, this.#r?.length !== 0 && (this.#r = tt, this.#p(), this.elementsRef.current.length = 0, this.labelsRef && (this.labelsRef.current.length = 0), this.#c(tt));
	}
	#c(e) {
		if (!this.#n?.size && !this.onMapChange) return;
		let t = function(e) {
			let t = /* @__PURE__ */ new Map();
			return e.forEach((e) => {
				t.set(e.element, {
					...e.registration.metadata,
					index: e.index
				});
			}), t;
		}(e);
		this.#n?.forEach((e) => e(t)), this.onMapChange?.(t);
	}
	#l() {
		this.dirty || (this.dirty = !0, this.requestFlush());
	}
	#u(e) {
		let t = this.elementsRef.current, n = this.labelsRef?.current;
		t.length = 0, n && (n.length = 0), e.forEach((e) => {
			t[e.index] = e.element, n && (n[e.index] = function(e) {
				let { label: t, textRef: n } = e.registration;
				return t === void 0 ? n?.current?.textContent ?? e.element.textContent : t;
			}(e));
		}), this.#i = t.length;
	}
	#d() {
		this.elementsRef.current = [], this.labelsRef && (this.labelsRef.current = []);
	}
	#f(e) {
		if (this.#p(), this.#o = e, typeof MutationObserver != "function" || e.length < 2) return;
		let t = new MutationObserver((t) => {
			(function(e) {
				for (let t of e) for (let e = 0; e < t.removedNodes.length; e += 1) if (t.removedNodes[e].isConnected) return !0;
				return !1;
			})(t) && !function(e) {
				let t = null;
				for (let n of e) if (n.isConnected) {
					if (t && wr(t, n) > 0) return !1;
					t = n;
				}
				return !0;
			}(e) && (this.#p(), this.#l());
		});
		this.#a = t;
		let n = /* @__PURE__ */ new Set();
		for (let t = 1; t < e.length; t += 1) {
			let r = Cr(e[t - 1], e[t]);
			r && n.add(r);
		}
		n.forEach((e) => t.observe(e, { childList: !0 }));
	}
	#p() {
		this.#a?.disconnect(), this.#a = null, this.#o = tt;
	}
}, xr = /* @__PURE__ */ new WeakSet();
function Sr(e) {
	return e.index === null || xr.has(e);
}
function Cr(e, t) {
	let n = e.parentElement;
	for (; n && !n.contains(t);) n = n.parentElement;
	return n;
}
function wr(e, t) {
	return e.nextElementSibling === t ? -1 : t.nextElementSibling === e ? 1 : e.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}
function Tr(e) {
	let t = (
	// node_modules/@base-ui/react/internals/composite/list/CompositeList.mjs
	function(e) {
		let { elementsRef: t, labelsRef: n, onMapChange: r } = e, i = pr(), a = A(() => new br({
			elementsRef: t,
			labelsRef: n,
			requestFlush: i
		})).current;
		return P(() => {
			a.onMapChange = r, a.setRefs(t, n), a.dirty && a.flush();
		}), P(() => () => a.dispose(), [a]), a.context;
	})(e);
	return /*#__PURE__*/ U.jsx(yr.Provider, {
		value: t,
		children: e.children
	});
}
// node_modules/@base-ui/react/field/control/FieldControlDataAttributes.mjs
var Er = "data-valid", ei = "data-invalid", 
// node_modules/@base-ui/react/internals/field-constants/constants.mjs
ti = {
	badInput: !1,
	customError: !1,
	patternMismatch: !1,
	rangeOverflow: !1,
	rangeUnderflow: !1,
	stepMismatch: !1,
	tooLong: !1,
	tooShort: !1,
	typeMismatch: !1,
	valid: null,
	valueMissing: !1
}, ni = {
	disabled: !1,
	valid: null,
	touched: !1,
	dirty: !1,
	filled: !1,
	focused: !1
}, ri = { valid(e) {
	return e === null ? null : e ? { [Er]: "" } : { [ei]: "" };
} }, 
// node_modules/@base-ui/react/internals/field-root-context/FieldRootContext.mjs
ii = {
	invalid: void 0,
	name: void 0,
	validityData: {
		state: ti,
		errors: [],
		error: "",
		value: "",
		initialValue: null
	},
	setValidityData: V,
	disabled: void 0,
	setTouched: V,
	setDirty: V,
	setFilled: V,
	setFocused: V,
	focusOwnerRef: { current: void 0 },
	validationMode: "onSubmit",
	shouldValidateOnChange: () => !1,
	state: ni,
	registerFieldControl: V,
	validation: {
		getValidationProps: (e, t = nt) => t,
		inputRef: { current: null },
		registeredInputs: /* @__PURE__ */ new Map(),
		registerInput: V,
		getInputControl: () => null,
		commit: async () => {},
		change: V
	}
}, ai = /*#__PURE__*/ D.createContext(ii);
function oi(e = !0) {
	let t = D.useContext(ai);
	if (t.setValidityData === V && !e) throw Error(ue(28));
	return t;
}
// node_modules/@base-ui/react/internals/field-register-control/useRegisterFieldControl.mjs
function si(e, t, n, r, i = !0, a) {
	let { registerFieldControl: o } = oi(), s = A(() => Symbol());
	P(() => {
		let c = s.current;
		i ? o(c, {
			controlRef: e,
			getValue: r,
			id: t,
			name: a,
			value: n
		}) : o(c, void 0);
	}, [
		e,
		i,
		r,
		t,
		a,
		o,
		s,
		n
	]), P(() => {
		let e = s.current;
		return () => {
			o(e, void 0);
		};
	}, [o, s]);
}
// node_modules/@base-ui/react/internals/form-context/FormContext.mjs
var ci = /*#__PURE__*/ D.createContext({
	elementRef: { current: null },
	formRef: { current: { fields: /* @__PURE__ */ new Map() } },
	errors: {},
	clearErrors: V,
	validationMode: "onSubmit",
	submitCountRef: { current: 0 }
});
function li() {
	return D.useContext(ci);
}
// node_modules/@base-ui/react/internals/labelable-provider/LabelableContext.mjs
var ui = /*#__PURE__*/ D.createContext({
	controlId: void 0,
	registerControlId: V,
	resetControlId: V,
	labelId: void 0,
	setLabelId: V,
	messageIds: [],
	setMessageIds: V,
	getDescriptionProps: (e) => e
});
function di() {
	return D.useContext(ui);
}
// node_modules/@base-ui/react/slider/utils/asc.mjs
function fi(e, t) {
	return e - t;
}
// node_modules/@base-ui/react/slider/utils/getSliderValue.mjs
function pi(e, t, n, r, i, a) {
	let o = lr(e, n, r);
	if (!i) return o;
	let s = a.slice();
	return s[t] = lr(o, a[t - 1] ?? -1e400, a[t + 1] ?? 1e400), s.sort(fi);
}
// node_modules/@base-ui/react/slider/utils/validateMinimumDistance.mjs
function mi(e, t, n) {
	if (!Array.isArray(e)) return !0;
	let r = t * n;
	for (let t = 0; t < e.length - 1; t += 1) if (!(Math.abs(e[t] - e[t + 1]) >= r)) return !1;
	return !0;
}
// node_modules/@base-ui/react/slider/root/stateAttributesMapping.mjs
var hi = () => null, gi = {
	activeThumbIndex: hi,
	max: hi,
	min: hi,
	minStepsBetweenValues: hi,
	step: hi,
	values: hi,
	...ri
}, 
// node_modules/@base-ui/react/slider/root/SliderRootContext.mjs
_i = /*#__PURE__*/ D.createContext(void 0);
function vi() {
	let e = D.useContext(_i);
	if (e === void 0) throw Error(ue(62));
	return e;
}
// node_modules/@base-ui/react/internals/reason-parts.mjs
var yi = "none", bi = "track-press", xi = "input-change", Si = "keyboard", Ci = "drag", wi = "disabled", Ti = "missing", Ei = "initial";
// node_modules/@base-ui/react/slider/root/SliderRoot.mjs
function ea(e, t) {
	return e === t || Array.isArray(e) && Array.isArray(t) && W(e, t);
}
var ta = /*#__PURE__*/ D.forwardRef(function(e, t) {
	let { "aria-labelledby": n, className: r, defaultValue: i, disabled: a = !1, id: o, format: s, largeStep: c = 10, locale: l, render: u, max: d = 100, min: f = 0, minStepsBetweenValues: p = 0, form: m, name: h, onValueChange: g, onValueCommitted: _, orientation: v = "horizontal", step: y = 1, thumbCollisionBehavior: b = "push", thumbAlignment: x = "center", value: S, style: C, ...w } = e, T = vr(o), E = T == null ? void 0 : `${T}-label`, O = M(g), k = M(_), { clearErrors: A } = li(), { state: ee, disabled: j, name: N, setTouched: te, setDirty: ne, validityData: F, validation: I } = oi(), { labelId: re } = di(), [ie, ae] = D.useState(), oe = n ?? function(e, t) {
		return e ?? t;
	}(re, ie), se = j || a, ce = N ?? h, [le, ue] = cr({
		controlled: S,
		default: i ?? f,
		name: "Slider"
	}), de = D.useRef(null), L = D.useRef(null), R = D.useRef([]), fe = D.useRef(null), pe = D.useRef(-1), me = D.useRef(yi), [he, _e] = D.useState(-1), [ve, ye] = D.useState(-1), [be, xe] = D.useState(!1), [Se, Ce] = D.useState(() => /* @__PURE__ */ new Map()), [we, Te] = D.useState([void 0, void 0]), Ee = M((e) => {
		_e(e), e !== -1 && ye(e);
	}), et = M((e) => {
		e && (L.current = e);
	}), V = Array.isArray(le), tt = D.useMemo(() => V ? le.map((e) => lr(e, f, d)).sort(fi) : [lr(le, f, d)], [
		d,
		f,
		V,
		le
	]), nt = V ? tt : tt[0];
	si(I.inputRef, T, nt, void 0, !se, h), fr(nt, () => {
		A(ce), I.change(nt);
		let e = F.initialValue;
		ne(!ea(nt, e));
	});
	let it = M((e, t) => {
		if (Number.isNaN(e) || ea(e, le)) return !1;
		let n = t.event, r = new n.constructor(n.type, n);
		return Object.defineProperty(r, "target", {
			writable: !0,
			value: {
				value: e,
				name: ce
			}
		}), t.event = r, O(e, t), !t.isCanceled && (me.current = t.reason, ue(e), !0);
	}), at = M((e, t, n) => {
		let r = pi(e, t, f, d, V, tt);
		if (mi(r, y, p)) {
			let e = "key" in n ? Si : xi, i = it(r, ur(e, n.nativeEvent, void 0, { activeThumbIndex: t }));
			te(!0), i && k(r, dr(e, n.nativeEvent));
		}
	});
	P(() => {
		if (!se) return;
		let e = B(z(de.current));
		ge(de.current, e) && e.blur(), he !== -1 && Ee(-1);
	}, [
		he,
		se,
		Ee
	]);
	let H = D.useMemo(() => ({
		...ee,
		activeThumbIndex: he,
		disabled: se,
		dragging: be,
		orientation: v,
		max: d,
		min: f,
		minStepsBetweenValues: p,
		step: y,
		values: tt
	}), [
		ee,
		he,
		se,
		be,
		d,
		f,
		p,
		v,
		y,
		tt
	]), ot = D.useMemo(() => ({
		controlRef: L,
		validation: I,
		format: s,
		handleInputChange: at,
		indicatorPosition: we,
		inset: x !== "center",
		isArrayValue: V,
		labelId: oe,
		rootLabelId: E,
		largeStep: c,
		lastUsedThumbIndex: ve,
		lastChangeReasonRef: me,
		form: m,
		locale: l,
		name: ce,
		onValueCommitted: k,
		pressedThumbCenterOffsetRef: fe,
		pressedThumbIndexRef: pe,
		registerFieldControlRef: et,
		renderBeforeHydration: x === "edge",
		setActive: Ee,
		setDragging: xe,
		setIndicatorPosition: Te,
		setLabelId: ae,
		setValue: it,
		state: H,
		thumbCollisionBehavior: b,
		thumbMap: Se,
		thumbRefs: R
	}), [
		oe,
		E,
		I,
		s,
		at,
		we,
		c,
		ve,
		m,
		l,
		ce,
		k,
		V,
		et,
		Ee,
		it,
		H,
		b,
		x,
		Se
	]), st = rt("div", e, {
		state: H,
		ref: [t, de],
		props: [
			{
				"aria-labelledby": oe,
				id: T,
				role: "group"
			},
			w,
			(e) => I.getValidationProps(se, e)
		],
		stateAttributesMapping: gi
	});
	return /*#__PURE__*/ U.jsx(_i.Provider, {
		value: ot,
		children: /*#__PURE__*/ U.jsx(Tr, {
			elementsRef: R,
			onMapChange: Ce,
			children: st
		})
	});
});
// node_modules/@base-ui/utils/stringifyLocale.mjs
function na(e) {
	return Array.isArray(e) ? e.map((e) => na(e)).join(",") : e == null ? "" : String(e);
}
// node_modules/@base-ui/utils/formatNumber.mjs
var ra = /* @__PURE__ */ new Map();
function ia(e, t, n) {
	return e == null ? "" : function(e, t) {
		let n = JSON.stringify({
			locale: na(e),
			options: t
		}), r = ra.get(n);
		if (r) return r;
		let i = new Intl.NumberFormat(e, t);
		return ra.set(n, i), i;
	}(t, n).format(e);
}
// node_modules/@base-ui/utils/hydration.mjs
var aa = () => () => {}, oa = () => !0, sa = () => !1, ca = Ee(18) ? function() {
	return O.useSyncExternalStore(aa, oa, sa);
} : function() {
	let [e, t] = D.useState(!1);
	return D.useEffect(() => {
		t(!0);
	}, []), e;
};
function la() {
	return !ca();
}
var ua = Ee(18) ?
// node_modules/@base-ui/react/utils/useFormatLocale.mjs
function(e) {
	let t = la();
	return e ?? (t ? "en-US" : void 0);
} : function(e) {
	return e;
}, 
// node_modules/@base-ui/utils/useAnimationFrame.mjs
da = null, fa = new class {
	callbacks = [];
	callbacksCount = 0;
	nextId = 1;
	startId = 1;
	isScheduled = !1;
	tick = (e) => {
		this.isScheduled = !1;
		let t = this.callbacks, n = this.callbacksCount;
		if (this.callbacks = [], this.callbacksCount = 0, this.startId = this.nextId, n > 0) for (let n = 0; n < t.length; n += 1) t[n]?.(e);
	};
	request(e) {
		let t = this.nextId;
		return this.nextId += 1, this.callbacks.push(e), this.callbacksCount += 1, this.isScheduled ||= (requestAnimationFrame(this.tick), !0), t;
	}
	cancel(e) {
		let t = e - this.startId;
		t < 0 || t >= this.callbacks.length || this.callbacks[t] !== null && (this.callbacks[t] = null, --this.callbacksCount);
	}
}(), pa = class e {
	static create() {
		return new e();
	}
	static request(e) {
		return fa.request(e);
	}
	static cancel(e) {
		return fa.cancel(e);
	}
	currentId = da;
	request(e) {
		this.cancel(), this.currentId = fa.request(() => {
			this.currentId = da, e();
		});
	}
	cancel = () => {
		this.currentId !== da && (fa.cancel(this.currentId), this.currentId = da);
	};
	disposeEffect = () => this.cancel;
};
function ma(e) {
	let t = {
		current: e,
		next: e,
		effect: () => {
			t.current = t.next;
		}
	};
	return t;
}
// node_modules/@base-ui/react/internals/direction-context/DirectionContext.mjs
var ha = /*#__PURE__*/ D.createContext(void 0);
function ga() {
	return D.useContext(ha)?.direction ?? "ltr";
}
// node_modules/@base-ui/react/slider/utils/getMidpoint.mjs
function _a(e, t) {
	let n = e.getBoundingClientRect();
	return t ? (n.top + n.bottom) / 2 : (n.left + n.right) / 2;
}
// node_modules/@base-ui/react/utils/decimal.mjs
function va(e) {
	if (Number.isInteger(e)) return 0;
	let [t, n = "0"] = String(e).split("e");
	return Math.max(0, (t.split(".")[1]?.length ?? 0) - Number(n));
}
// node_modules/@base-ui/react/slider/utils/roundValueToStep.mjs
function ya(e, t, n) {
	let r = Math.round((e - n) / t) * t + n;
	return Number(r.toFixed(Math.max(va(t), va(n))));
}
// node_modules/@base-ui/react/slider/utils/getPushedThumbValues.mjs
function ba(e, t, n, r, i, a, o, s) {
	let c = e.slice(), l = a * o, u = c.length - 1, d = s ?? e;
	c[t] = lr(n, r + t * l, i - (u - t) * l);
	for (let n = t + 1; n <= u; n += 1) {
		let t = c[n - 1] + l, r = i - (u - n) * l, a = d[n], o = a < e[n] ? a : e[n];
		c[n] = lr(o, t, r);
	}
	for (let n = t - 1; n >= 0; --n) {
		let t = c[n + 1] - l, i = r + n * l, a = d[n], o = a > e[n] ? a : e[n];
		c[n] = lr(o, i, t);
	}
	for (let e = 0; e <= u; e += 1) c[e] = Number(c[e].toFixed(12));
	return c;
}
// node_modules/@base-ui/react/slider/control/SliderControl.mjs
var xa = 2;
function Sa(e, t) {
	return e ? (parseFloat(e[`border${t}Width`]) || 0) + (parseFloat(e[`padding${t}`]) || 0) : 0;
}
function Ca(e, t) {
	if (t.current != null && e.changedTouches) {
		for (let n = 0; n < e.changedTouches.length; n += 1) {
			let r = e.changedTouches[n];
			if (r.identifier === t.current) return {
				x: r.clientX,
				y: r.clientY
			};
		}
		return null;
	}
	return {
		x: e.clientX,
		y: e.clientY
	};
}
var wa = /*#__PURE__*/ D.forwardRef(function(e, t) {
	var n, r;
	let { render: i, className: a, style: o, ...s } = e, { inset: c, isArrayValue: l, lastChangeReasonRef: u, onValueCommitted: d, pressedThumbCenterOffsetRef: f, pressedThumbIndexRef: p, registerFieldControlRef: m, renderBeforeHydration: h, setActive: g, setDragging: _, setValue: v, state: b, thumbCollisionBehavior: S, thumbRefs: C } = vi(), { disabled: w, dragging: T, max: E, min: O, minStepsBetweenValues: k, orientation: ee, step: j, values: N } = b, te = ga(), ne = N.length > 1, F = ee === "vertical", I = D.useRef(null), re = D.useRef(null), ie = M((e) => {
		e && re.current == null && (re.current = y(e).getComputedStyle(e));
	}), ae = D.useRef(null), oe = D.useRef(0), se = D.useRef(0), ce = D.useRef(null), le = D.useRef(null), ue = D.useRef(!1), de = (n = N, r = A(ma, n).current, r.next = n, P(r.effect), r);
	function L(e) {
		return e?.querySelector("input[type=\"range\"]");
	}
	function R(e) {
		p.current = e, C.current[e] || (f.current = null);
	}
	function fe() {
		p.current = -1, f.current = null;
	}
	function pe(e) {
		return x(e) && C.current.some((t) => ge(t, e) && L(t)?.disabled === !0);
	}
	function me(e) {
		let t = I.current, n = p.current;
		if (!t || n < 0 || n >= N.length) return n >= N.length && (ce.current = null), null;
		let { width: r, height: i, bottom: a, left: o, right: s } = t.getBoundingClientRect(), c = re.current, u = Sa(c, F ? "Top" : "InlineStart"), d = Sa(c, F ? "Bottom" : "InlineEnd"), m = se.current, h = (F ? i : r) - u - d - m * 2, g = e[F ? "y" : "x"] - (f.current ?? 0), _ = lr(((F ? a - g - d : (te === "rtl" ? s - g : g - o) - u) - m) / h, 0, 1), v = lr(ya((E - O) * _ + O, j, O), O, E);
		return ne ? (
		// node_modules/@base-ui/react/slider/utils/resolveThumbCollision.mjs
		function(e, t, n, r, i, a, o, s, c, l) {
			let u = n ?? t;
			if (u.length < 2) return {
				value: a,
				thumbIndex: 0,
				didSwap: !1
			};
			if (e === "push") return {
				value: ba(u, i, a, o, s, c, l),
				thumbIndex: i,
				didSwap: !1
			};
			let d = c * l, f = u.slice(), p = f[i - 1], m = f[i + 1], h = p == null ? o : p + d, g = m == null ? s : m - d, _ = Number(lr(a, h, g).toFixed(12));
			f[i] = _;
			let v = i;
			if (e === "swap") {
				let e = u[i];
				a > e && m != null && a >= m - 1e-7 ? v += 1 : a < e && p != null && a <= p + 1e-7 && --v;
			}
			if (v === i) return {
				value: f,
				thumbIndex: i,
				didSwap: !1
			};
			let y = (r ?? t).slice(0, f.length);
			y[i] = _;
			let b = v > i ? Math.max(a, f[v]) : Math.min(a, f[v]), x = ba(f, v, b, o, s, c, l, y), S = x[i - 1], C = x[i + 1], w = lr(_, Math.max(S == null ? o : S + d, o + i * d), Math.min(C == null ? s : C - d, s - (x.length - 1 - i) * d));
			return x[i] = Number(w.toFixed(12)), {
				value: x,
				thumbIndex: v,
				didSwap: !0
			};
		})(S, N, de.current, le.current, n, v, O, E, j, k) : {
			value: l ? [v] : v,
			thumbIndex: n,
			didSwap: !1
		};
	}
	function he(e) {
		le.current = ne ? N.slice() : null, ce.current = null, de.current = N;
		let t = p.current, n = t;
		if (t > -1 && t < N.length) for (; n > 0 && N[n - 1] === E;) --n;
		else {
			let t = F ? "y" : "x", r;
			n = -1;
			for (let i = 0; i < C.current.length; i += 1) {
				let a = C.current[i];
				if (x(a) && !L(a)?.disabled) {
					let o = Math.abs(e[t] - _a(a, F));
					(r === void 0 || o <= r) && (n = i, r = o);
				}
			}
		}
		if (n > -1 && n !== t && R(n), c) {
			let e = C.current[n];
			x(e) && (se.current = e.getBoundingClientRect()[F ? "height" : "width"] / 2);
		}
		return me(e);
	}
	function ve(e) {
		L(C.current[e])?.focus({
			preventScroll: !0,
			focusVisible: !1
		});
	}
	function ye(e, t, n) {
		v(e.value, ur(t, n, void 0, { activeThumbIndex: e.thumbIndex })) && (ce.current = e.value, de.current = Array.isArray(e.value) ? e.value : [e.value], e.didSwap && (R(e.thumbIndex), ve(e.thumbIndex)));
	}
	let be = M((e) => {
		let t = Ca(e, ae);
		if (t == null) return;
		if (oe.current += 1, e.type === "pointermove" && e.buttons === 0) {
			xe(e);
			return;
		}
		let n = me(t);
		n != null && mi(n.value, j, k) && (!T && oe.current > xa && _(!0), ye(n, Ci, e));
	}), xe = M((e) => {
		if (Ca(e, ae) == null) return;
		g(-1), _(!1), f.current = null;
		let t = ce.current;
		t == null || Array.isArray(t) && t.length !== N.length || d(t, dr(u.current, e)), "pointerType" in e && I.current?.hasPointerCapture(e.pointerId) && I.current?.releasePointerCapture(e.pointerId), p.current = -1, we();
	}), Se = M((e) => {
		ae.current ?? xe(e);
	}), Ce = M((e) => {
		let t = ue.current;
		if (ue.current = !1, w) return;
		if (pe(_e(e))) {
			fe();
			return;
		}
		let n = e.changedTouches[0];
		if (n == null) return;
		if (ae.current = n.identifier, !t) {
			let t = he({
				x: n.clientX,
				y: n.clientY
			});
			if (t == null) return;
			ve(t.thumbIndex), ye(t, bi, e), oe.current = 0;
		}
		let r = z(I.current);
		r.addEventListener("touchmove", be, { passive: !0 }), r.addEventListener("touchend", xe, { passive: !0 }), r.addEventListener("touchcancel", xe, { passive: !0 });
	}), we = M(() => {
		let e = z(I.current);
		e.removeEventListener("pointermove", be), e.removeEventListener("pointerup", xe), e.removeEventListener("pointercancel", Se), e.removeEventListener("touchmove", be), e.removeEventListener("touchend", xe), e.removeEventListener("touchcancel", xe), ae.current = null, le.current = null, ce.current = null, ue.current = !1;
	}), Te = function() {
		let e = A(pa.create).current;
		return (
		// node_modules/@base-ui/utils/useOnMount.mjs
		function(e) {
			D.useEffect(e, tt);
		})(e.disposeEffect), e;
	}();
	return D.useEffect(() => {
		let e = I.current, t = e && (
		// node_modules/@base-ui/utils/addEventListener.mjs
		function(e, t, n, r) {
			return e.addEventListener(t, n, r), () => {
				e.removeEventListener(t, n, r);
			};
		})(e, "touchstart", Ce, { passive: !0 });
		return () => {
			t?.(), we();
		};
	}, [
		we,
		Ce,
		I
	]), D.useEffect(() => {
		w && we();
	}, [w, we]), rt("div", e, {
		state: b,
		ref: [
			t,
			m,
			I,
			ie
		],
		props: [{
			"data-base-ui-slider-control": h ? "" : void 0,
			onPointerDown(e) {
				var t;
				ue.current = !1;
				let n = I.current, r = _e(e.nativeEvent);
				if (!n || w || e.defaultPrevented || !x(r) || e.button !== 0) return;
				if (pe(r)) {
					fe();
					return;
				}
				let i = he({
					x: e.clientX,
					y: e.clientY
				});
				if (i == null) return;
				ge(C.current[i.thumbIndex], B(z(n))) ? e.preventDefault() : Te.request(() => {
					ve(i.thumbIndex);
				}), _(!0), f.current ?? ye(i, bi, e.nativeEvent), e.nativeEvent.pointerId && n.setPointerCapture(e.nativeEvent.pointerId), oe.current = 0, ue.current = (t = e.pointerType) === "touch" || t === "pen";
				let a = z(n);
				a.addEventListener("pointermove", be, { passive: !0 }), a.addEventListener("pointerup", xe, { once: !0 }), a.addEventListener("pointercancel", Se, { once: !0 });
			}
		}, s],
		stateAttributesMapping: gi
	});
}), 
// node_modules/@base-ui/react/slider/track/SliderTrack.mjs
Ta = /*#__PURE__*/ D.forwardRef(function(e, t) {
	let { render: n, className: r, style: i, ...a } = e, { state: o } = vi();
	return rt("div", e, {
		state: o,
		ref: t,
		props: [{ style: { position: "relative" } }, a],
		stateAttributesMapping: gi
	});
}), 
// node_modules/@base-ui/utils/visuallyHidden.mjs
Ea = {
	clipPath: "inset(50%)",
	overflow: "hidden",
	whiteSpace: "nowrap",
	border: 0,
	padding: 0,
	width: 1,
	height: 1,
	margin: -1
}, eo = {
	...Ea,
	position: "fixed",
	margin: 0,
	top: -1,
	left: 0
}, to = {
	...Ea,
	position: "absolute"
}, no = {
	...eo,
	width: 0,
	height: 0,
	top: 0
};
// node_modules/@base-ui/react/utils/valueToPercent.mjs
function ro(e, t, n) {
	return (e - t) * 100 / (n - t);
}
// node_modules/@base-ui/utils/isElementDisabled.mjs
function io(e) {
	return e == null || e.hasAttribute("disabled") || e.getAttribute("aria-disabled") === "true";
}
// node_modules/@base-ui/react/internals/composite/listIndex.mjs
function ao(e, t) {
	return t < 0 || t >= e.length;
}
function oo(e, { startingIndex: t = -1, decrement: n, disabledIndices: r, amount: i = 1 } = {}) {
	let a = t;
	do
		a += n ? -i : i;
	while (a >= 0 && a <= e.length - 1 && so(e, a, r));
	return a;
}
function so(e, t, n, r = !1) {
	if (typeof n == "function" ? n(t) : n?.includes(t)) return !0;
	let i = e[t];
	return i ? i.matches(":disabled") || !n && io(i) ? !0 : r ? i.hidden : !co(i) : !1;
}
function co(e, t = e ? T(e) : null) {
	return !e || !e.isConnected || !t || t.visibility === "hidden" || t.visibility === "collapse" ? !1 : typeof e.checkVisibility == "function" ? e.checkVisibility() : t.display !== "none" && t.display !== "contents";
}
// node_modules/@base-ui/react/internals/composite/composite.mjs
var lo = "ArrowUp", uo = "ArrowDown", fo = "ArrowLeft", po = "ArrowRight", mo = /* @__PURE__ */ new Set([
	lo,
	uo,
	fo,
	po,
	"Home",
	"End"
]), ho = [
	"Shift",
	"Control",
	"Alt",
	"Meta"
];
function go(e) {
	return S(e) && (e.tagName === "TEXTAREA" || e.tagName === "INPUT" && e.selectionStart != null);
}
function _o(e, t, n, r) {
	e && t && t.scrollTo && e.scrollTo({
		left: vo(e, t, !0, r !== "vertical", n === "ltr"),
		top: vo(e, t, !1, r !== "horizontal", !1),
		behavior: "auto"
	});
}
function vo(e, t, n, r, i) {
	let a = n ? "Left" : "Top", o = n ? "Right" : "Bottom", s = n ? "Width" : "Height", c = e[`scroll${a}`], l = e[`client${s}`];
	if (r && l < e[`scroll${s}`]) {
		let r = function(e, t) {
			let n = yo(e), r = yo(t), i = n.left - r.left - t.clientLeft, a = n.top - r.top - t.clientTop, o = E(e);
			for (; S(o) && o !== t && !w(o);) i -= o.scrollLeft, a -= o.scrollTop, o = E(o);
			return {
				left: i,
				top: a
			};
		}(t, e)[n ? "left" : "top"], u = T(e), d = T(t), f = parseFloat(u[`scrollPadding${a}`]) || 0, p = parseFloat(u[`scrollPadding${o}`]) || 0, m = r - (parseFloat(d[`scrollMargin${a}`]) || 0), h = r + t[`offset${s}`] + (parseFloat(d[`scrollMargin${o}`]) || 0), g = m < c + f;
		if (h > c + l - p && (i || !g)) return h - l + p;
		if (g) return m - f;
	}
	return c;
}
function yo(e) {
	let t = 0, n = 0, r = e;
	for (; r != null;) {
		t += r.offsetLeft, n += r.offsetTop;
		let e = r.offsetParent;
		e != null && (t += e.clientLeft, n += e.clientTop), r = e;
	}
	return {
		left: t,
		top: n
	};
}
// node_modules/@base-ui/react/internals/composite/list/useCompositeListItem.mjs
function bo(e = {}) {
	let { guess: t, label: n, metadata: r, textRef: i, index: a, list: o } = e, s = D.useContext(yr), { register: c, unregister: l, guessIndex: u } = o ?? s, d = -1, [f, p] = D.useState(a == null && t ? () => (d === -1 && (d = u()), d) : -1), m = a ?? f, h = A(() => function(e, t) {
		let n = {
			element: null,
			index: e,
			setIndex(e) {
				n.index !== e && (n.index = e, t(e));
			}
		};
		return n;
	}(f, p)).current;
	return {
		ref: D.useCallback((e) => {
			h.element && l(h.element), h.element = e, e && c(e, {
				metadata: r ?? null,
				index: a ?? null,
				label: n,
				textRef: i,
				setIndex: h.setIndex
			});
		}, [
			a,
			c,
			l,
			r,
			n,
			i,
			h
		]),
		index: m
	};
}
// node_modules/@base-ui/react/internals/csp-context/CSPContext.mjs
var xo = /*#__PURE__*/ D.createContext(void 0), So = { disableStyleElements: !1 };
// node_modules/@base-ui/react/internals/PrehydrationScript.mjs
function Co(e) {
	let { script: t } = e, { nonce: n } = D.useContext(xo) ?? So;
	return la() ? /*#__PURE__*/ U.jsx("script", {
		nonce: n,
		dangerouslySetInnerHTML: { __html: t },
		suppressHydrationWarning: !0
	}) : null;
}
// node_modules/@base-ui/react/internals/field-root-context/useSetFieldFocused.mjs
function wo(e, t, n) {
	let { setFocused: r, focusOwnerRef: i } = oi(), a = M((t) => {
		(t ? !e : i.current === a) && (i.current = t && a, n?.(t), r(t));
	});
	return P(() => {
		let e = t.current;
		return e?.getRootNode()?.activeElement === e && a(!0), () => a(!1);
	}, [
		e,
		t,
		a
	]), a;
}
// node_modules/@base-ui/react/internals/labelable-provider/useLabelableId.mjs
function To(e = {}) {
	let { id: t, enabled: n = !0 } = e, { controlId: r, registerControlId: i, resetControlId: a } = di(), o = vr(), s = A(() => Symbol()), c = D.useRef(!1), l = D.useRef(!1), u = M(() => {
		c.current && i !== V && (c.current = !1, i(s.current, void 0));
	});
	return P(() => {
		if (!n || i === V) {
			u();
			return;
		}
		let e;
		if (t !== void 0) l.current = !0, e = t;
		else if (l.current) e = o;
		else {
			a();
			return;
		}
		e === void 0 ? u() : (c.current = !0, i(s.current, e));
	}, [
		t,
		n,
		i,
		a,
		o,
		s,
		u
	]), P(() => u, [u]), (n ? r : void 0) ?? t ?? o;
}
// node_modules/@base-ui/react/slider/thumb/SliderThumbDataAttributes.mjs
var Eo = "data-index", 
// node_modules/@base-ui/react/slider/thumb/SliderThumb.mjs
es, ts = /* @__PURE__ */ new Set([
	...mo,
	"PageUp",
	"PageDown"
]), ns = /*#__PURE__*/ D.forwardRef(function(e, t) {
	let { render: n, children: r, className: i, "aria-describedby": a, "aria-label": o, "aria-labelledby": s, "aria-valuetext": c, disabled: l = !1, getAriaLabel: u, getAriaValueText: d, id: f, index: p, inputRef: m, onBlur: h, onFocus: g, onKeyDown: _, tabIndex: v, style: b, ...x } = e, S = vr(f), { lastUsedThumbIndex: C, controlRef: w, validation: T, format: E, handleInputChange: O, inset: k, isArrayValue: A, labelId: ee, largeStep: j, locale: N, form: te, name: ne, pressedThumbCenterOffsetRef: F, pressedThumbIndexRef: re, renderBeforeHydration: ie, setActive: ae, setIndicatorPosition: oe, state: se, thumbRefs: ce } = vi(), { activeThumbIndex: le, disabled: ue, max: de, min: L, minStepsBetweenValues: R, orientation: fe, step: pe, values: me } = se, z = ua(N), B = ga(), _e = l || ue, ve = me.length > 1, ye = fe === "vertical", be = B === "rtl", { setTouched: xe, validationMode: Ce } = oi(), we = D.useRef(null), Te = D.useRef(null), Ee = wo(_e, Te), et = D.useRef(!1), V = vr(), tt = To(), nt = ve ? V : tt, { ref: it, index: at } = bo({ metadata: D.useMemo(() => ({ inputId: nt }), [nt]) }), H = ve ? p ?? at : 0, st = H === me.length - 1, ct = me[H], lt = ro(ct, L, de), [ut, dt] = D.useState(), ft = la(), pt = C >= 0 && C < me.length ? C : -1, mt = D.useRef([void 0, -1]), ht = M((e) => {
		let t = w.current, n = we.current;
		if (!t || !n) return;
		let r = n.getBoundingClientRect(), i = t.getBoundingClientRect(), a = ye ? "height" : "width";
		if (!i[a]) return;
		let o = i[a] - r[a], s = (r[a] / 2 + o * lt / 100) / i[a] * 100, c = Number.isFinite(s) ? s : void 0, l = -1;
		H === 0 ? l = 0 : st && (l = 1);
		let [u, d] = mt.current;
		if (c === u && l === d) return;
		mt.current = [c, l];
		let f = () => {
			dt(c), l === 0 ? oe((e) => [c, e[1]]) : l === 1 && oe((e) => [e[0], c]);
		};
		e ? ot.flushSync(f) : f();
	});
	P(() => {
		k && ht();
	}, [
		ht,
		k,
		lt,
		H,
		st
	]), P(() => {
		if (!k) return;
		let e, t = !1;
		return queueMicrotask(() => {
			let n = w.current, r = we.current;
			if (t || !n || !r) return;
			let i = y(n).ResizeObserver;
			typeof i == "function" && (e = new i(() => ht(!0)), e.observe(n), e.observe(r)), ht(!0);
		}), () => {
			t = !0, e?.disconnect();
		};
	}, [
		w,
		ht,
		k
	]);
	let gt = ye ? "bottom" : "insetInlineStart", _t = ye ? "left" : "top", vt, yt, bt;
	le === H ? vt = ve ? 2 : 1 : ve && pt === H && (vt = 1), yt = !k && !Number.isFinite(lt) ? eo : {
		position: "absolute",
		[gt]: k ? "var(--position)" : `${lt}%`,
		[_t]: "50%",
		translate: `${(ye || !be ? -1 : 1) * 50}% ${(ye ? 1 : -1) * 50}%`,
		zIndex: vt,
		...k && {
			"--position": `${ut ?? 0}%`,
			visibility: ie && ft || ut === void 0 ? "hidden" : void 0
		}
	}, ye && (bt = be ? "vertical-rl" : "vertical-lr");
	let xt = typeof u == "function" ? u(H) : o, St = I({
		"aria-label": xt,
		"aria-labelledby": s ?? (xt == null ? ee : void 0),
		"aria-describedby": a,
		"aria-orientation": fe,
		"aria-valuenow": ct,
		"aria-valuetext": typeof d == "function" ? d(ia(ct, z, E), ct, H) : c ?? function(e, t, n, r) {
			if (!(t < 0)) return e.length === 2 ? `${ia(e[t], r, n)} ${t === 0 ? "start" : "end"} range` : n ? ia(e[t], r, n) : void 0;
		}(me, H, E, z),
		disabled: _e,
		form: te,
		id: nt,
		max: de,
		min: L,
		name: ne,
		onChange(e) {
			O(e.currentTarget.valueAsNumber, H, e);
		},
		onFocus(e) {
			let t = et.current;
			et.current = !1, ae(H), Ee(!0), t && e.stopPropagation();
		},
		onBlur(e) {
			et.current ? e.stopPropagation() : (ae(-1), ce.current.some((t) => ge(t, e.relatedTarget)) || (xe(!0), Ee(!1), Ce === "onBlur" && T.commit(pi(ct, H, L, de, A, me))));
		},
		onKeyDown(e) {
			let { key: t } = e, n;
			if (e.defaultPrevented || !ts.has(t)) return;
			if (mo.has(t) && e.stopPropagation(), t === "End") n = ve && Number.isFinite(me[H + 1]) ? me[H + 1] - pe * R : de;
			else if (t === "Home") n = ve && Number.isFinite(me[H - 1]) ? me[H - 1] + pe * R : L;
			else {
				let r = t === "ArrowUp" || t === "PageUp" || t === (be ? "ArrowLeft" : "ArrowRight");
				n = function(e, t, n, r, i) {
					let a = e + t * n;
					return lr(Number(a.toFixed(Math.max(va(e), va(t), va(r)))), r, i);
				}(ya(ct, pe, L), e.shiftKey || t === "PageUp" || t === "PageDown" ? j : pe, r ? 1 : -1, L, de);
			}
			let r = e.currentTarget;
			(function(e) {
				if (!e || he) return !0;
				try {
					return e.matches(":focus-visible");
				} catch {
					return !0;
				}
			})(r) || (et.current = !0, r.blur(), r.focus({
				preventScroll: !0,
				focusVisible: !0
			})), O(n, H, e), e.preventDefault();
		},
		step: pe,
		style: {
			...eo,
			top: 0,
			width: "100%",
			height: "100%",
			writingMode: bt
		},
		tabIndex: v,
		type: "range",
		value: ct ?? ""
	}, (e) => T.getValidationProps(_e, e), {
		onFocus(e) {
			et.current || g?.(e);
		},
		onBlur(e) {
			et.current || h?.(e);
		},
		onKeyDown: _
	}), Ct = Se(Te, T.inputRef, m);
	return rt("div", e, {
		state: {
			...se,
			disabled: _e
		},
		ref: [
			t,
			it,
			we
		],
		props: [{
			[Eo]: H,
			children: /*#__PURE__*/ U.jsxs(D.Fragment, { children: [
				r,
				/*#__PURE__*/ U.jsx("input", {
					ref: Ct,
					...St,
					suppressHydrationWarning: !0
				}),
				k && st && ie && (es ||= /*#__PURE__*/ U.jsx(Co, { script: "" }))
			] }),
			id: S,
			onPointerDown(e) {
				_e || (re.current = H, F.current = (ye ? e.clientY : e.clientX) - _a(e.currentTarget, ye));
			},
			style: yt,
			suppressHydrationWarning: ie || void 0
		}, x],
		stateAttributesMapping: gi
	});
}), rs = /*#__PURE__*/ D.forwardRef(function(e, t) {
	let { render: n, className: r, style: i, ...a } = e, { indicatorPosition: o, inset: s, renderBeforeHydration: c, state: l } = vi(), { max: u, min: d, orientation: f, values: p } = l, m = la(), h = (
	// node_modules/@base-ui/react/slider/indicator/SliderIndicator.mjs
	function(e, t, n, r, i, a) {
		let o = {
			visibility: a || n && (r === void 0 || t && i === void 0) ? "hidden" : void 0,
			position: e ? "absolute" : "relative",
			[e ? "width" : "height"]: "inherit"
		}, s = `${r ?? 0}%`, c = `${(i ?? 0) - (r ?? 0)}%`;
		return n && (o["--start-position"] = s, s = "var(--start-position)", t && (o["--relative-size"] = c, c = "var(--relative-size)")), o[e ? "bottom" : "insetInlineStart"] = t ? s : 0, o[e ? "height" : "width"] = t ? c : s, o;
	})(f === "vertical", p.length > 1, s, s ? o[0] : ro(p[0], d, u), s ? o[1] : ro(p[p.length - 1], d, u), s && c && m);
	return rt("div", e, {
		state: l,
		ref: t,
		props: [{
			"data-base-ui-slider-indicator": c ? "" : void 0,
			style: h,
			suppressHydrationWarning: c || void 0
		}, a],
		stateAttributesMapping: gi
	});
});
// src/components/ui/slider.tsx
function is({ className: e, defaultValue: t, value: n, min: r = 0, max: i = 100, ...a }) {
	let o = Array.isArray(n) ? n : Array.isArray(t) ? t : [r, i];
	return /* @__PURE__ */ U.jsx(ta, {
		className: ir("data-horizontal:w-full data-vertical:h-full", e),
		"data-slot": "slider",
		defaultValue: t,
		value: n,
		min: r,
		max: i,
		thumbAlignment: "edge",
		...a,
		children: /* @__PURE__ */ U.jsxs(wa, {
			className: "relative flex w-full touch-none items-center select-none data-disabled:opacity-50 data-vertical:h-full data-vertical:min-h-40 data-vertical:w-auto data-vertical:flex-col",
			children: [/* @__PURE__ */ U.jsx(Ta, {
				"data-slot": "slider-track",
				className: "relative grow overflow-hidden rounded-full bg-input/90 select-none data-horizontal:h-2 data-horizontal:w-full data-vertical:h-full data-vertical:w-2",
				children: /* @__PURE__ */ U.jsx(rs, {
					"data-slot": "slider-range",
					className: "bg-primary select-none data-horizontal:h-full data-vertical:w-full"
				})
			}), Array.from({ length: o.length }, (e, t) => /* @__PURE__ */ U.jsx(ns, {
				"data-slot": "slider-thumb",
				className: "block h-4 w-6 shrink-0 rounded-full bg-white shadow-md ring-1 ring-black/10 transition-[color,box-shadow,background-color] select-none not-dark:bg-clip-padding hover:ring-4 hover:ring-ring/30 focus-visible:ring-4 focus-visible:ring-ring/30 focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-50 data-vertical:h-6 data-vertical:w-4"
			}, t))]
		})
	});
}
// node_modules/@base-ui/react/switch/root/SwitchRootContext.mjs
var as = /*#__PURE__*/ D.createContext(void 0), 
// node_modules/@base-ui/react/switch/root/SwitchRootDataAttributes.mjs
os = "data-checked", ss = "data-unchecked", 
// node_modules/@base-ui/react/switch/stateAttributesMapping.mjs
cs = {
	...ri,
	checked(e) {
		return e ? { [os]: "" } : { [ss]: "" };
	}
};
// node_modules/@base-ui/react/internals/labelable-provider/useAriaLabelledBy.mjs
function ls(e, t, n, r = !0, i, a) {
	let [o, s] = D.useState(), c = vr(i ? `${i}-label` : void 0), l = !!a?.trim(), u = e ?? (l ? void 0 : t) ?? o;
	return P(() => {
		let i = e || t || l || !r ? void 0 : function(e, t) {
			let n = function(e) {
				if (!e) return;
				let t = e.parentElement;
				if (t && t.tagName === "LABEL") return t;
				let n = e.id;
				if (n) {
					let t = e.nextElementSibling;
					if (t && t.htmlFor === n) return t;
				}
				let r = e.labels;
				return r && r[0];
			}(e);
			if (n) return !n.id && t && (n.id = t), n.id || void 0;
		}(n.current, c);
		o !== i && s(i);
	}), u;
}
// node_modules/@base-ui/react/internals/handleHiddenInputInvalid.mjs
function us(e) {
	let { style: t } = e.currentTarget;
	t.width = "1px", t.height = "1px";
}
// node_modules/@base-ui/react/switch/root/SwitchRoot.mjs
var ds = /*#__PURE__*/ D.forwardRef(function(e, t) {
	let { checked: n, className: r, defaultChecked: i, "aria-labelledby": a, form: o, id: s, inputRef: c, name: l, nativeButton: u = !1, onCheckedChange: d, readOnly: f = !1, required: p = !1, disabled: m = !1, render: h, uncheckedValue: g, value: _, style: v, ...y } = e, { clearErrors: b } = li(), { state: x, setTouched: S, setDirty: C, validityData: w, setFilled: T, validationMode: E, disabled: O, name: k, validation: A } = oi(), { labelId: ee } = di(), j = O || m, M = k ?? l, N = D.useRef(null), te = Se(N, c, A.inputRef), ne = D.useRef(null), F = wo(j, ne), I = vr(), re = To({ id: s }), ie = u ? void 0 : re, [ae, oe] = cr({
		controlled: n,
		default: !!i,
		name: "Switch",
		state: "checked"
	});
	si(ne, I, ae, void 0, !j, l), P(() => {
		T(ae);
	}, [ae, T]), fr(ae, () => {
		b(M), C(ae !== w.initialValue), A.change(ae);
	});
	let { getButtonProps: se, buttonRef: ce } = be({
		disabled: j,
		native: u
	}), le = ls(a, ee, N, !u, ie, (
	// node_modules/@base-ui/react/internals/resolveRenderedAriaLabel.mjs
	function(e) {
		let t = at(e.render);
		if (/*#__PURE__*/ D.isValidElement(t)) {
			let e = t.props;
			if (Object.hasOwn(e, "aria-label")) return e["aria-label"];
		}
		return e["aria-label"];
	})(e)), ue = {
		id: u ? re : I,
		role: "switch",
		"aria-checked": ae,
		"aria-readonly": f || void 0,
		"aria-required": p || void 0,
		"aria-labelledby": le,
		onFocus() {
			F(!0);
		},
		onBlur() {
			let e = N.current;
			e && !j && (S(!0), F(!1), E === "onBlur" && A.commit(e.checked));
		},
		onClick(e) {
			if (f || j) return;
			e.preventDefault();
			let t = N.current;
			t && ye(t, e);
		}
	}, de = {
		...A.getValidationProps(j),
		checked: ae,
		disabled: j,
		form: o,
		id: ie,
		name: M,
		required: p,
		style: M ? to : no,
		onInvalid: us,
		tabIndex: -1,
		type: "checkbox",
		"aria-hidden": !0,
		ref: te,
		onChange(e) {
			if (e.nativeEvent.defaultPrevented) return;
			if (f) {
				e.preventDefault();
				return;
			}
			let t = e.currentTarget.checked, n = ur(yi, e.nativeEvent);
			d?.(t, n), n.isCanceled || oe(t);
		},
		onClick(e) {
			e.stopPropagation();
		},
		onFocus() {
			ne.current?.focus();
		},
		..._ === void 0 ? nt : { value: _ }
	}, L = D.useMemo(() => ({
		...x,
		checked: ae,
		disabled: j,
		readOnly: f,
		required: p
	}), [
		x,
		ae,
		j,
		f,
		p
	]), R = rt("span", e, {
		state: L,
		ref: [
			t,
			ne,
			ce
		],
		props: [
			ue,
			y,
			se,
			(e) => A.getValidationProps(j, e)
		],
		stateAttributesMapping: cs
	});
	return /*#__PURE__*/ U.jsxs(as.Provider, {
		value: L,
		children: [
			R,
			!ae && M && g !== void 0 && /*#__PURE__*/ U.jsx("input", {
				type: "hidden",
				form: o,
				name: M,
				value: g,
				disabled: j
			}),
			/*#__PURE__*/ U.jsx("input", {
				...de,
				suppressHydrationWarning: !0
			})
		]
	});
}), 
// node_modules/@base-ui/react/switch/thumb/SwitchThumb.mjs
fs = /*#__PURE__*/ D.forwardRef(function(e, t) {
	let { render: n, className: r, style: i, ...a } = e;
	return rt("span", e, {
		state: function() {
			let e = D.useContext(as);
			if (e === void 0) throw Error(ue(63));
			return e;
		}(),
		ref: t,
		stateAttributesMapping: cs,
		props: a
	});
});
// src/components/ui/switch.tsx
function ps({ className: e, size: t = "default", ...n }) {
	return /* @__PURE__ */ U.jsx(ds, {
		"data-slot": "switch",
		"data-size": t,
		className: ir("peer group/switch relative inline-flex shrink-0 items-center rounded-full border-2 transition-all outline-none group-has-[:focus-visible]/field-label:ring-0 after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-[size=default]:h-5 data-[size=default]:w-11 data-[size=sm]:h-4 data-[size=sm]:w-7 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-checked:border-primary data-checked:bg-primary group-has-[:focus-visible]/field-label:data-checked:border-primary data-unchecked:border-transparent data-unchecked:bg-input/90 group-has-[:focus-visible]/field-label:data-unchecked:border-transparent data-disabled:cursor-not-allowed data-disabled:opacity-50", e),
		...n,
		children: /* @__PURE__ */ U.jsx(fs, {
			"data-slot": "switch-thumb",
			className: "pointer-events-none block rounded-full bg-background shadow-sm ring-0 transition-transform not-dark:bg-clip-padding group-data-[size=default]/switch:h-4 group-data-[size=default]/switch:w-6 group-data-[size=sm]/switch:h-3 group-data-[size=sm]/switch:w-4 data-checked:translate-x-[calc(100%-8px)] dark:data-checked:bg-primary-foreground data-unchecked:translate-x-0 dark:data-unchecked:bg-foreground"
		})
	});
}
// node_modules/@base-ui/react/tabs/root/TabsRootContext.mjs
var ms = /*#__PURE__*/ D.createContext(void 0);
function hs() {
	let e = D.useContext(ms);
	if (e === void 0) throw Error(ue(64));
	return e;
}
// node_modules/@base-ui/react/tabs/root/TabsRootDataAttributes.mjs
var gs = "data-activation-direction", 
// node_modules/@base-ui/react/tabs/root/stateAttributesMapping.mjs
_s = { tabActivationDirection: (e) => ({ [gs]: e }) }, 
// node_modules/@base-ui/react/tabs/root/TabsRoot.mjs
vs = /*#__PURE__*/ D.forwardRef(function(e, t) {
	let { className: n, defaultValue: r = 0, onValueChange: i, orientation: a = "horizontal", render: o, value: s, style: c, ...l } = e, u = e.defaultValue !== void 0, d = D.useRef([]), [f, p] = D.useState(() => /* @__PURE__ */ new Map()), [m, h] = cr({
		controlled: s,
		default: r,
		name: "Tabs",
		state: "value"
	}), g = s !== void 0, [_, v] = D.useState(() => /* @__PURE__ */ new Map()), y = D.useRef(void 0), b = D.useCallback((e) => ys(_, e)?.[0] ?? null, [_]), [x, S] = D.useState(() => ({
		previousValue: m,
		tabActivationDirection: "none"
	})), { previousValue: C, tabActivationDirection: w } = x, T = w, E = m;
	C !== m && (T = bs(C, m, a, _), C != null && m != null && ys(_, m) == null && (E = C));
	let O = C !== E || w !== T;
	P(() => {
		O && S({
			previousValue: E,
			tabActivationDirection: T
		});
	}, [
		E,
		O,
		T
	]);
	let k = M((e, t) => {
		t.activationDirection = bs(m, e, a, _), i?.(e, t), t.isCanceled || h(() => e);
	}), A = M((e, t) => {
		i?.(e, ur(t, void 0, void 0, { activationDirection: "none" }));
	}), ee = M((e, t) => (p((n) => {
		let r = new Map(n);
		return r.set(e, t), r;
	}), () => {
		p((n) => {
			if (n.get(e) !== t) return n;
			let r = new Map(n);
			return r.delete(e), r;
		});
	})), j = D.useCallback((e) => f.get(e), [f]), N = D.useCallback((e) => ys(_, e)?.[1].id, [_]), te = D.useMemo(() => ({
		getTabElementBySelectedValue: b,
		getTabIdByPanelValue: N,
		getTabPanelIdByValue: j,
		onValueChange: k,
		orientation: a,
		registerMountedTabPanel: ee,
		setTabMap: v,
		tabActivationDirection: T,
		value: m
	}), [
		b,
		N,
		j,
		k,
		a,
		ee,
		v,
		T,
		m
	]), ne = D.useRef(!u), F = D.useRef(r), I = D.useRef(u);
	P(() => {
		if (g) return;
		function e(e, t) {
			h(() => e), S({
				previousValue: e,
				tabActivationDirection: "none"
			}), A(e, t), ne.current = !1;
		}
		if (_.size === 0) {
			m !== null && y.current?.isConnected === !1 && e(null, Ti);
			return;
		}
		y.current = _.keys().next().value;
		let t = ys(_, m)?.[1], n = t?.disabled, r = t == null && m !== null;
		if (!n && m === F.current && (I.current = !1), I.current && n && m === F.current) return;
		let i = ne.current;
		if (n || r) {
			let t = null;
			for (let e of _.values()) if (!e.disabled) {
				t = e.value ?? null;
				break;
			}
			if (m === t) {
				ne.current = !1;
				return;
			}
			let r = Ti;
			i ? r = Ei : n && (r = wi), e(t, r);
		} else i && t != null && (A(m, Ei), ne.current = !1);
	}, [
		g,
		A,
		h,
		_,
		m
	]);
	let re = rt("div", e, {
		state: {
			orientation: a,
			tabActivationDirection: T
		},
		ref: t,
		props: l,
		stateAttributesMapping: _s
	});
	return /*#__PURE__*/ U.jsx(ms.Provider, {
		value: te,
		children: /*#__PURE__*/ U.jsx(Tr, {
			elementsRef: d,
			children: re
		})
	});
});
function ys(e, t) {
	for (let n of e) if (t === n[1].value) return n;
}
function bs(e, t, n, r) {
	if (e == null || t == null) return "none";
	let [i, a, o] = n === "horizontal" ? [
		"left",
		"left",
		"right"
	] : [
		"top",
		"up",
		"down"
	], s = ys(r, e)?.[0], c = ys(r, t)?.[0];
	if (s == null || c == null) return s !== c && (typeof e == "number" || typeof e == "string") && typeof e == typeof t ? t > e ? o : a : "none";
	let l = s.getBoundingClientRect()[i], u = c.getBoundingClientRect()[i];
	return u < l ? a : u > l ? o : "none";
}
// node_modules/@base-ui/react/internals/composite/constants.mjs
var xs = "data-composite-item-active", Ss = "data-base-ui-composite-root";
// node_modules/@base-ui/react/internals/composite/item/useCompositeItem.mjs
function Cs(e = {}) {
	let { highlightItemOnHover: t, highlightedIndex: n, onHighlightedIndexChange: r } = L(), { ref: i, index: a } = bo(e), o = n === a, s = D.useRef(null), c = Se(i, s);
	return {
		compositeProps: {
			tabIndex: o ? 0 : -1,
			onFocus() {
				r(a);
			},
			onMouseMove() {
				let e = s.current;
				t && e && !o && !io(e) && e.focus();
			}
		},
		compositeRef: c,
		index: a
	};
}
// node_modules/@base-ui/react/tabs/list/TabsListContext.mjs
var ws = /*#__PURE__*/ D.createContext(void 0), 
// node_modules/@base-ui/react/tabs/tab/TabsTab.mjs
Ts = /*#__PURE__*/ D.forwardRef(function(e, t) {
	let { className: n, disabled: r = !1, render: i, value: a, id: o, nativeButton: s = !0, style: c, ...l } = e, { value: u, getTabPanelIdByValue: d, onValueChange: f, orientation: p, tabActivationDirection: m } = hs(), { activateOnFocus: h, registerTabResizeObserverElement: g, tabsListElement: _ } = function() {
		let e = D.useContext(ws);
		if (e === void 0) throw Error(ue(65));
		return e;
	}(), { highlightedIndex: v, onHighlightedIndexChange: y } = L(), b = (
	// node_modules/@base-ui/react/internals/resolveRenderedId.mjs
	function(e, t) {
		let n = at(e.render);
		if (/*#__PURE__*/ D.isValidElement(n)) {
			let e = n.props;
			if (Object.hasOwn(e, "id")) return e.id ?? "";
		}
		return e.id ?? t;
	})(e, vr(o)) || void 0, { compositeProps: x, compositeRef: S, index: C } = Cs({ metadata: D.useMemo(() => ({
		disabled: r,
		id: b,
		value: a
	}), [
		r,
		b,
		a
	]) }), w = a === u, T = D.useRef(!1), E = D.useRef(null), O = M((e) => {
		E.current?.(), E.current = e ? g(e) : null;
	});
	P(() => {
		T.current ? T.current = !1 : w && C > -1 && v !== C && (_ != null && ge(_, B(z(_))) || r || y(C));
	}, [
		w,
		C,
		v,
		y,
		r,
		_
	]);
	let { getButtonProps: k, buttonRef: A } = be({
		disabled: r,
		native: s,
		focusableWhenDisabled: !0
	}), ee = d(a), j = D.useRef(!1);
	function N(e) {
		f(a, ur(yi, e.nativeEvent, void 0, { activationDirection: "none" }));
	}
	return rt("button", e, {
		state: {
			disabled: r,
			active: w,
			orientation: p,
			tabActivationDirection: m
		},
		ref: [
			t,
			A,
			S,
			O
		],
		props: [
			x,
			{
				role: "tab",
				"aria-controls": ee,
				"aria-selected": w,
				id: b,
				onClick: function(e) {
					w || r || N(e);
				},
				onFocus: function(e) {
					w || r || h && !j.current && N(e);
				},
				onPointerDown: function(e) {
					if (w || r) return;
					j.current = e.button !== 0;
					let t = z(e.currentTarget);
					function n() {
						j.current = !1, t.removeEventListener("pointerup", n), t.removeEventListener("pointercancel", n);
					}
					t.addEventListener("pointerup", n), t.addEventListener("pointercancel", n);
				},
				[xs]: w ? "" : void 0,
				onKeyDownCapture() {
					T.current = !0;
				}
			},
			l,
			k
		],
		stateAttributesMapping: _s
	});
});
function Es(e, t, n = 0, r = !1) {
	let i = -1;
	for (let n = 0; n < e.length; n += 1) {
		let a = e[n];
		if (a && !so(e, n, t, r)) {
			if (a.hasAttribute("data-composite-item-active")) return n;
			i === -1 && (i = n);
		}
	}
	return i === -1 ? n : i;
}
// node_modules/@base-ui/react/internals/composite/root/CompositeRoot.mjs
function ec(e) {
	let { render: t, className: n, style: r, refs: i = tt, props: a = tt, state: o, stateAttributesMapping: s, highlightedIndex: c, onHighlightedIndexChange: l, orientation: u, grid: d, loopFocus: f, onLoop: p, enableHomeAndEndKeys: m, onMapChange: h, stopEventPropagation: g = !0, rootRef: _, disabledIndices: v, modifierKeys: y, highlightItemOnHover: b = !1, tag: x = "div", ...S } = e, { props: C, highlightedIndex: w, onHighlightedIndexChange: T, elementsRef: E, onMapChange: O, relayKeyboardEvent: k, syncTabStop: A } = (
	// node_modules/@base-ui/react/internals/composite/root/useCompositeRoot.mjs
	function(e) {
		let { loopFocus: t = !0, orientation: n = "both", grid: r, onLoop: i, direction: a, highlightedIndex: o, onHighlightedIndexChange: s, rootRef: c, enableHomeAndEndKeys: l, stopEventPropagation: u, disabledIndices: d, modifierKeys: f = tt } = e, [p, m] = D.useState(0), h = D.useRef(null), g = Se(h, c), _ = D.useRef([]), v = D.useRef(!1), y = D.useRef(null), b = o ?? p, x = M((e, t) => {
			if (y.current = _.current[e] ?? null, (s ?? m)(e), t) {
				let t = _.current[e];
				_o(h.current, t, a, n);
			}
		}), S = M(() => {
			let e = _.current;
			if (e[b]?.isConnected === !1) return null;
			let t = B(z(h.current)), n = e.find((e) => e === t) ?? e.find((e) => e?.hasAttribute("data-composite-item-active")) ?? null, r = n ? e.indexOf(n) : -1, i = r;
			return (!n || n !== t) && so(e, r === -1 ? b : r, d) && (i = Es(e, d, -1)) === -1 && (i = co(h.current) ? r : Es(e, d, r, !0)), i !== -1 && x(i), n;
		}), C = M((e) => {
			if (e.size === 0) return;
			let t = B(z(h.current));
			if (v.current) {
				let e = _.current, n = e.indexOf(y.current), r = t ? e.indexOf(t) : -1;
				if (n === -1 && r !== -1) x(r);
				else if (n === -1) {
					let t = e[b];
					!t || so(e, b, d) ? x(Es(e, d)) : y.current = t;
				} else n !== b && x(n);
			} else v.current = !0, _o(h.current, S(), a, n);
		});
		P(() => {
			if (d == null || o != null || !v.current) return;
			let e = _.current;
			if (so(e, b, d)) {
				let t = oo(e, { disabledIndices: d });
				ao(e, t) || x(t);
			}
		}, [
			d,
			o,
			b,
			_,
			x
		]);
		let w = M((e, t, n) => i ? i(e, t, n, _) : n), T = M((e) => {
			let o = e.key === "Home" || e.key === "End";
			if (!mo.has(e.key) || !l && o || function(e, t) {
				for (let n of ho) if (!t.includes(n) && e.getModifierState(n)) return !0;
				return !1;
			}(e, f) || !h.current) return;
			let s = a === "rtl", c = s ? fo : po, p = s ? po : fo, m = n === "vertical" ? uo : c, g = n === "vertical" ? lo : p, v = _e(e.nativeEvent);
			if (v != null && go(v) && !io(v)) {
				let t = v.selectionStart, n = v.selectionEnd, r = v.value;
				if (t == null || e.shiftKey || t !== n || e.key !== g && t < r.length || e.key !== m && t > 0) return;
			}
			let y = b, S = function(e, t) {
				return oo(e.current, { disabledIndices: t });
			}(_, d), C = function(e, t) {
				return oo(e.current, {
					decrement: !0,
					startingIndex: e.current.length,
					disabledIndices: t
				});
			}(_, d);
			r && (y = r({
				disabledIndices: d,
				elementsRef: _,
				event: e,
				highlightedIndex: b,
				loopFocus: t,
				maxIndex: C,
				minIndex: S,
				onLoop: w,
				orientation: n,
				rtl: s
			}));
			let T = n !== "vertical" && e.key === c || n !== "horizontal" && e.key === "ArrowDown", E = n !== "vertical" && e.key === p || n !== "horizontal" && e.key === "ArrowUp";
			l && (e.key === "Home" ? y = S : e.key === "End" && (y = C)), y === b && (T || E) && (t && y === (T ? C : S) ? (y = T ? S : C, i && (y = i(e, b, y, _))) : y = oo(_.current, {
				startingIndex: y,
				decrement: E,
				disabledIndices: d
			})), y !== b && !ao(_.current, y) && (u && e.stopPropagation(), (r || o || T || E) && e.preventDefault(), x(y, !0), queueMicrotask(() => {
				_.current[y]?.focus();
			}));
		});
		function E(e) {
			return !ge(h.current, e.target);
		}
		return {
			props: {
				[Ss]: "",
				ref: g,
				onFocus(e) {
					if (E(e)) return;
					let t = _e(e.nativeEvent), n = _.current.indexOf(t);
					n !== -1 && x(n), t != null && go(t) && t.setSelectionRange(0, t.value.length);
				},
				onKeyDown(e) {
					E(e) || T(e);
				}
			},
			highlightedIndex: b,
			onHighlightedIndexChange: x,
			elementsRef: _,
			onMapChange: C,
			relayKeyboardEvent: T,
			syncTabStop: S
		};
	})({
		grid: d,
		loopFocus: f,
		onLoop: p,
		orientation: u,
		highlightedIndex: c,
		onHighlightedIndexChange: l,
		rootRef: _,
		stopEventPropagation: g,
		enableHomeAndEndKeys: m,
		direction: ga(),
		disabledIndices: v,
		modifierKeys: y
	}), ee = rt(x, e, {
		state: o,
		ref: i,
		props: [
			C,
			...a,
			S
		],
		stateAttributesMapping: s
	}), j = D.useMemo(() => ({
		highlightedIndex: w,
		onHighlightedIndexChange: T,
		highlightItemOnHover: b,
		relayKeyboardEvent: k,
		syncTabStop: A
	}), [
		w,
		T,
		b,
		k,
		A
	]);
	return /*#__PURE__*/ U.jsx(de.Provider, {
		value: j,
		children: /*#__PURE__*/ U.jsx(Tr, {
			elementsRef: E,
			onMapChange: (e) => {
				h?.(e), O(e);
			},
			children: ee
		})
	});
}
// node_modules/@base-ui/react/tabs/list/TabsList.mjs
var tc = /*#__PURE__*/ D.forwardRef(function(e, t) {
	let { activateOnFocus: n = !1, className: r, loopFocus: i = !0, render: a, style: o, ...s } = e, { orientation: c, setTabMap: l, tabActivationDirection: u } = hs(), [d, f] = D.useState(0), [p, m] = D.useState(null), h = D.useRef(/* @__PURE__ */ new Set()), g = D.useRef(/* @__PURE__ */ new Set()), _ = D.useRef(null);
	P(() => {
		if (typeof ResizeObserver > "u") return;
		let e = new ResizeObserver(() => {
			h.current.forEach((e) => {
				e();
			});
		});
		return _.current = e, p && e.observe(p), g.current.forEach((t) => {
			e.observe(t);
		}), () => {
			e.disconnect(), _.current = null;
		};
	}, [p]);
	let v = M((e) => (h.current.add(e), () => {
		h.current.delete(e);
	})), y = M((e) => (g.current.add(e), _.current?.observe(e), () => {
		g.current.delete(e), _.current?.unobserve(e);
	})), b = {
		orientation: c,
		tabActivationDirection: u
	}, x = {
		"aria-orientation": c === "vertical" ? "vertical" : void 0,
		role: "tablist"
	}, S = D.useMemo(() => ({
		activateOnFocus: n,
		registerIndicatorUpdateListener: v,
		registerTabResizeObserverElement: y,
		tabsListElement: p
	}), [
		n,
		v,
		y,
		p
	]);
	return /*#__PURE__*/ U.jsx(ws.Provider, {
		value: S,
		children: /*#__PURE__*/ U.jsx(ec, {
			render: a,
			className: r,
			style: o,
			state: b,
			refs: [t, m],
			props: [x, s],
			stateAttributesMapping: _s,
			highlightedIndex: d,
			enableHomeAndEndKeys: !0,
			loopFocus: i,
			orientation: c,
			onHighlightedIndexChange: f,
			onMapChange: l,
			disabledIndices: tt
		})
	});
});
// src/components/ui/tabs.tsx
function nc({ className: e, orientation: t = "horizontal", ...n }) {
	return /* @__PURE__ */ U.jsx(vs, {
		"data-slot": "tabs",
		"data-orientation": t,
		className: ir("group/tabs flex gap-2 data-horizontal:flex-col", e),
		...n
	});
}
var rc = dt("group/tabs-list inline-flex w-fit items-center justify-center rounded-full p-1 text-muted-foreground group-data-horizontal/tabs:h-9 group-data-vertical/tabs:h-fit group-data-vertical/tabs:flex-col group-data-vertical/tabs:rounded-2xl data-[variant=line]:rounded-none", {
	variants: { variant: {
		default: "bg-muted",
		line: "gap-1 bg-transparent"
	} },
	defaultVariants: { variant: "default" }
});
function ic({ className: e, variant: t = "default", ...n }) {
	return /* @__PURE__ */ U.jsx(tc, {
		"data-slot": "tabs-list",
		"data-variant": t,
		className: ir(rc({ variant: t }), e),
		...n
	});
}
function ac({ className: e, ...t }) {
	return /* @__PURE__ */ U.jsx(Ts, {
		"data-slot": "tabs-trigger",
		className: ir("relative inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-2 rounded-full border border-transparent! px-3 py-1 text-sm font-medium whitespace-nowrap text-foreground/60 transition-all group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start group-data-vertical/tabs:rounded-2xl group-data-vertical/tabs:px-3 group-data-vertical/tabs:py-1.5 hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 aria-disabled:pointer-events-none aria-disabled:opacity-50 dark:text-muted-foreground dark:hover:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4", "group-data-[variant=line]/tabs-list:bg-transparent group-data-[variant=line]/tabs-list:data-active:bg-transparent dark:group-data-[variant=line]/tabs-list:data-active:border-transparent dark:group-data-[variant=line]/tabs-list:data-active:bg-transparent", "data-active:bg-background data-active:text-foreground dark:data-active:border-input dark:data-active:bg-input/30 dark:data-active:text-foreground", "after:absolute after:bg-foreground after:opacity-0 after:transition-opacity group-data-horizontal/tabs:after:inset-x-0 group-data-horizontal/tabs:after:bottom-[-5px] group-data-horizontal/tabs:after:h-0.5 group-data-vertical/tabs:after:inset-y-0 group-data-vertical/tabs:after:-right-1 group-data-vertical/tabs:after:w-0.5 group-data-[variant=line]/tabs-list:data-active:after:opacity-100", e),
		...t
	});
}
// node_modules/@base-ui/react/toggle-group/ToggleGroupContext.mjs
var oc = /*#__PURE__*/ D.createContext(void 0);
// node_modules/@base-ui/react/internals/composite/item/CompositeItem.mjs
function sc(e) {
	let { render: t, className: n, style: r, state: i, props: a = tt, refs: o = tt, metadata: s, stateAttributesMapping: c, tag: l = "div", ...u } = e, { compositeProps: d, compositeRef: f } = Cs({ metadata: s });
	return rt(l, e, {
		state: i,
		ref: [f, ...o],
		props: [
			d,
			...a,
			u
		],
		stateAttributesMapping: c
	});
}
// node_modules/@base-ui/react/toggle/Toggle.mjs
var cc = /*#__PURE__*/ D.forwardRef(function(e, t) {
	let { className: n, defaultPressed: r = !1, disabled: i = !1, form: a, onPressedChange: o, pressed: s, render: c, type: l, value: u, nativeButton: d = !0, style: f, ...p } = e, m = vr(u || void 0), h = D.useContext(oc), g = (i || h?.disabled) ?? !1, [_, v] = cr({
		controlled: h ? m !== void 0 && h.value?.includes(m) === !0 : s,
		default: r,
		name: "Toggle",
		state: "pressed"
	}), { getButtonProps: y, buttonRef: b } = be({
		disabled: g,
		native: d
	}), x = {
		disabled: g,
		pressed: _
	}, S = [b, t], C = [
		{
			"aria-pressed": _,
			onClick(e) {
				let t = !_, n = ur(yi, e.nativeEvent);
				o?.(t, n), n.isCanceled || (m && h?.setGroupValue?.(m, t, n), n.isCanceled || v(t));
			}
		},
		p,
		y
	], w = rt("button", e, {
		enabled: !h,
		state: x,
		ref: S,
		props: C
	}), T = D.useMemo(() => ({
		disabled: g,
		focusableWhenDisabled: !1
	}), [g]);
	return h ? /*#__PURE__*/ U.jsx(sc, {
		tag: "button",
		render: c,
		className: n,
		style: f,
		metadata: T,
		state: x,
		refs: S,
		props: C
	}) : w;
}), 
// node_modules/@base-ui/react/toolbar/root/ToolbarRootContext.mjs
lc = /*#__PURE__*/ D.createContext(void 0), 
// node_modules/@base-ui/react/toolbar/group/ToolbarGroupContext.mjs
uc = /*#__PURE__*/ D.createContext(void 0), 
// node_modules/@base-ui/react/toggle-group/ToggleGroup.mjs
dc = /*#__PURE__*/ D.forwardRef(function(e, t) {
	let { defaultValue: n, disabled: r = !1, loopFocus: i = !0, onValueChange: a, orientation: o = "horizontal", multiple: s = !1, value: c, className: l, render: u, style: d, ...f } = e, p = D.useContext(lc), m = D.useContext(uc), h = c !== void 0 || n !== void 0, g = p?.disabled || m?.disabled || r, [_, v] = cr({
		controlled: c,
		default: n ?? tt,
		name: "ToggleGroup",
		state: "value"
	}), y = M((e, t, n) => {
		let r;
		s ? (r = _.slice(), t ? r.push(e) : r.splice(_.indexOf(e), 1)) : r = t ? [e] : [], a?.(r, n), n.isCanceled || v(r);
	}), b = {
		disabled: g,
		multiple: s,
		orientation: o
	}, x = D.useMemo(() => ({
		disabled: g,
		setGroupValue: y,
		value: _,
		isValueInitialized: h
	}), [
		g,
		y,
		_,
		h
	]), S = { role: "group" }, C = rt("div", e, {
		enabled: !!p,
		state: b,
		ref: t,
		props: [S, f]
	});
	return /*#__PURE__*/ U.jsx(oc.Provider, {
		value: x,
		children: p ? C : /*#__PURE__*/ U.jsx(ec, {
			render: u,
			className: l,
			style: d,
			state: b,
			refs: [t],
			props: [S, f],
			loopFocus: i,
			enableHomeAndEndKeys: !0,
			orientation: o
		})
	});
}), 
// src/components/ui/toggle.tsx
fc = dt("group/toggle inline-flex items-center justify-center gap-1 rounded-3xl text-sm font-medium whitespace-nowrap transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 aria-pressed:bg-muted dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4", {
	variants: {
		variant: {
			default: "bg-transparent",
			outline: "border border-input bg-transparent hover:bg-muted"
		},
		size: {
			default: "h-9 min-w-9 px-3 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5",
			sm: "h-8 min-w-8 px-3 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
			lg: "h-10 min-w-10 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3"
		}
	},
	defaultVariants: {
		variant: "default",
		size: "default"
	}
}), 
// src/components/ui/toggle-group.tsx
pc = D.createContext({
	size: "default",
	variant: "default",
	spacing: 2,
	orientation: "horizontal"
});
function mc({ className: e, variant: t, size: n, spacing: r = 2, orientation: i = "horizontal", children: a, ...o }) {
	return /* @__PURE__ */ U.jsx(dc, {
		"data-slot": "toggle-group",
		"data-variant": t,
		"data-size": n,
		"data-spacing": r,
		"data-orientation": i,
		style: { "--gap": r },
		className: ir("group/toggle-group flex w-fit flex-row items-center gap-[--spacing(var(--gap))] data-[spacing=0]:data-[variant=outline]:rounded-3xl data-vertical:flex-col data-vertical:items-stretch", e),
		...o,
		children: /* @__PURE__ */ U.jsx(pc.Provider, {
			value: {
				variant: t,
				size: n,
				spacing: r,
				orientation: i
			},
			children: a
		})
	});
}
function hc({ className: e, children: t, variant: n = "default", size: r = "default", ...i }) {
	let a = D.useContext(pc);
	return /* @__PURE__ */ U.jsx(cc, {
		"data-slot": "toggle-group-item",
		"data-variant": a.variant || n,
		"data-size": a.size || r,
		"data-spacing": a.spacing,
		className: ir("shrink-0 group-data-[spacing=0]/toggle-group:rounded-none group-data-[spacing=0]/toggle-group:px-3 group-data-[spacing=0]/toggle-group:shadow-none focus:z-10 focus-visible:z-10 group-data-[spacing=0]/toggle-group:has-data-[icon=inline-end]:pr-2.5 group-data-[spacing=0]/toggle-group:has-data-[icon=inline-start]:pl-2.5 group-data-horizontal/toggle-group:data-[spacing=0]:first:rounded-l-3xl group-data-vertical/toggle-group:data-[spacing=0]:first:rounded-t-3xl group-data-horizontal/toggle-group:data-[spacing=0]:last:rounded-r-3xl group-data-vertical/toggle-group:data-[spacing=0]:last:rounded-b-3xl data-[state=on]:bg-muted group-data-horizontal/toggle-group:data-[spacing=0]:data-[variant=outline]:border-l-0 group-data-vertical/toggle-group:data-[spacing=0]:data-[variant=outline]:border-t-0 group-data-horizontal/toggle-group:data-[spacing=0]:data-[variant=outline]:first:border-l group-data-vertical/toggle-group:data-[spacing=0]:data-[variant=outline]:first:border-t", fc({
			variant: a.variant || n,
			size: a.size || r
		}), e),
		...i,
		children: t
	});
}
// node_modules/lucide-react/dist/esm/shared/src/utils/toKebabCase.mjs
var gc = (e) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(e) ? e : (e.match(/\d+[xX]\d+|[A-Z]?[a-z]+|[A-Z]|\d+/g) ?? []).join("-").toLowerCase();
// node_modules/lucide-react/dist/esm/shared/src/utils/toLucideIconData.mjs
function _c(e, t, n = []) {
	if (t == null) throw Error("[lucide]: iconNode is required when icon name is used");
	return {
		name: gc(e),
		size: 24,
		node: t,
		...n.length > 0 ? { aliases: n } : {}
	};
}
// node_modules/lucide-react/dist/esm/shared/src/utils/toCamelCase.mjs
var vc = (e) => {
	let t = "", n = !1;
	for (let r of e) r === "-" || r === "_" || r <= " " ? n = t.length > 0 : (t.length === 0 ? t += r.toLowerCase() : t += n ? r.toUpperCase() : r, n = !1);
	return t;
}, 
// node_modules/lucide-react/dist/esm/shared/src/utils/toPascalCase.mjs
yc = (e) => {
	let t = vc(e);
	return t.charAt(0).toUpperCase() + t.slice(1);
}, 
// node_modules/lucide-react/dist/esm/shared/src/utils/mergeClasses.mjs
bc = (...e) => {
	let t = /* @__PURE__ */ new Set();
	for (let n of e) if (typeof n == "string") for (let e of n.split(/\s+/)) e && t.add(e);
	return [...t].join(" ");
}, 
// node_modules/lucide-react/dist/esm/shared/src/build/defaultAttributes.mjs
xc = {
	xmlns: "http://www.w3.org/2000/svg",
	width: 24,
	height: 24,
	viewBox: "0 0 24 24",
	fill: "none",
	stroke: "currentColor",
	"stroke-width": 2,
	"stroke-linecap": "round",
	"stroke-linejoin": "round"
};
// node_modules/lucide-react/dist/esm/shared/src/build/buildLucideIconNode.mjs
function Sc(e) {
	return e != null;
}
function Cc(e, t = {}) {
	let n = t.attributeNames ?? {}, r = (e) => n[e] ?? e, i = e.size ?? e.width ?? xc.width, a = e.size ?? e.height ?? xc.height, o = e.aliases?.filter((e) => typeof e == "string" && e.trim() !== "").map((e) => `lucide-${e}`) ?? [], s = [...e.name ? [`lucide-${e.name}`] : [], ...o], c = t.className?.split(" ").filter(Boolean) ?? [], l = t.includeDefaultClasses === !1 ? bc(...c) : bc("lucide", ...s, ...c), u = t.strokeWidth ?? xc["stroke-width"];
	if (t.absoluteStrokeWidth) {
		let n = Number(u) * Number(e.size ?? e.width ?? xc.width) / Number(t.size ?? t.width ?? xc.width);
		Number.isFinite(n) && (u = n);
	}
	return [
		"svg",
		{
			...Object.entries(xc).reduce((e, [t, n]) => (e[r(t)] = n, e), {}),
			..."color" in t && t.color && { [r("stroke")]: t.color },
			..."size" in t && Sc(t.size) && {
				[r("width")]: t.size,
				[r("height")]: t.size
			},
			..."width" in t && Sc(t.width) && { [r("width")]: t.width },
			..."height" in t && Sc(t.height) && { [r("height")]: t.height },
			[r("stroke-width")]: u,
			...l && { [r("class")]: l },
			[r("viewBox")]: `0 0 ${i} ${a}`,
			...t.hasA11yProp === !1 ? { [r("aria-hidden")]: "true" } : {},
			..."attributes" in t && t.attributes
		},
		e.node.map((e) => {
			let [n, i, a] = e, o = t.nonScalingStroke ? {
				[r("vector-effect")]: "non-scaling-stroke",
				...i
			} : i;
			return a ? [
				n,
				o,
				a
			] : [n, o];
		})
	];
}
// node_modules/lucide-react/dist/esm/shared/src/build/buildLucideIconForReact.mjs
function wc(e, t = {}) {
	return Cc(e, {
		...t,
		attributeNames: {
			...t.attributeNames,
			class: "className",
			"stroke-width": "strokeWidth",
			"stroke-linecap": "strokeLinecap",
			"stroke-linejoin": "strokeLinejoin",
			"vector-effect": "vectorEffect"
		}
	});
}
// node_modules/lucide-react/dist/esm/shared/src/utils/hasA11yProp.mjs
var Tc = (e) => {
	if (typeof e != "object" || !e) return !1;
	for (let t in e) if (Object.prototype.hasOwnProperty.call(e, t) && (t.startsWith("aria-") || t === "role" || t === "title") && e[t] != null) return !0;
	return !1;
}, 
// node_modules/lucide-react/dist/esm/context.mjs
Ec = D.createContext({}), 
// node_modules/lucide-react/dist/esm/Icon.mjs
el = D.forwardRef(({ color: e, size: t, width: n, height: r, strokeWidth: i, absoluteStrokeWidth: a, nonScalingStroke: o, className: s = "", children: c, iconNode: l = [], icon: u = {
	node: l,
	aliases: [],
	size: 24
}, ...d }, f) => {
	let { size: p = 24, strokeWidth: m = 2, absoluteStrokeWidth: h = !1, nonScalingStroke: g = !1, color: _ = "currentColor", className: v = "" } = D.useContext(Ec) ?? {}, y = Tc(d), [b, x, S = []] = wc(u, {
		color: e ?? _,
		width: n ?? t ?? p,
		height: r ?? t ?? p,
		strokeWidth: i ?? m,
		absoluteStrokeWidth: a ?? h,
		nonScalingStroke: o ?? g,
		className: bc(v, s),
		hasA11yProp: y,
		attributes: d
	});
	return D.createElement(b, {
		ref: f,
		...x
	}, [...S.map(([e, t]) => D.createElement(e, t)), ...Array.isArray(c) ? c : [c]]);
});
// node_modules/lucide-react/dist/esm/createLucideIcon.mjs
function G(e, t = [], n = []) {
	let r = typeof e == "string" ? _c(e, t, n) : e, i = D.forwardRef(({ className: e, ...t }, n) => D.createElement(el, {
		ref: n,
		icon: r,
		className: e,
		...t
	}));
	return r.name && (i.displayName = yc(r.name)), i;
}
// node_modules/lucide-react/dist/esm/icons/arrow-down.mjs
var tl = {
	name: "arrow-down",
	size: 24,
	node: [["path", {
		d: "M12 5v14",
		key: "s699le"
	}], ["path", {
		d: "m19 12-7 7-7-7",
		key: "1idqje"
	}]]
};
tl.node;
var nl = G(tl), 
// node_modules/lucide-react/dist/esm/icons/arrow-left.mjs
rl = {
	name: "arrow-left",
	size: 24,
	node: [["path", {
		d: "m12 19-7-7 7-7",
		key: "1l729n"
	}], ["path", {
		d: "M19 12H5",
		key: "x3x0zl"
	}]]
};
rl.node;
var il = G(rl), 
// node_modules/lucide-react/dist/esm/icons/arrow-right.mjs
al = {
	name: "arrow-right",
	size: 24,
	node: [["path", {
		d: "M5 12h14",
		key: "1ays0h"
	}], ["path", {
		d: "m12 5 7 7-7 7",
		key: "xquz4c"
	}]]
};
al.node;
var ol = G(al), 
// node_modules/lucide-react/dist/esm/icons/arrow-up.mjs
sl = {
	name: "arrow-up",
	size: 24,
	node: [["path", {
		d: "m5 12 7-7 7 7",
		key: "hav0vg"
	}], ["path", {
		d: "M12 19V5",
		key: "x0mq9r"
	}]]
};
sl.node;
var cl = G(sl), 
// node_modules/lucide-react/dist/esm/icons/chart-column.mjs
ll = {
	name: "chart-column",
	size: 24,
	node: [
		["path", {
			d: "M3 3v16a2 2 0 0 0 2 2h16",
			key: "c24i48"
		}],
		["path", {
			d: "M18 17V9",
			key: "2bz60n"
		}],
		["path", {
			d: "M13 17V5",
			key: "1frdt8"
		}],
		["path", {
			d: "M8 17v-3",
			key: "17ska0"
		}]
	],
	aliases: ["bar-chart-3"]
};
ll.node;
var ul = G(ll), 
// node_modules/lucide-react/dist/esm/icons/check.mjs
dl = {
	name: "check",
	size: 24,
	node: [["path", {
		d: "M20 6 9 17l-5-5",
		key: "1gmf2c"
	}]]
};
dl.node;
var fl = G(dl), 
// node_modules/lucide-react/dist/esm/icons/chevron-down.mjs
pl = {
	name: "chevron-down",
	size: 24,
	node: [["path", {
		d: "m6 9 6 6 6-6",
		key: "qrunsl"
	}]]
};
pl.node;
var ml = G(pl), 
// node_modules/lucide-react/dist/esm/icons/chevron-left.mjs
hl = {
	name: "chevron-left",
	size: 24,
	node: [["path", {
		d: "m15 18-6-6 6-6",
		key: "1wnfg3"
	}]]
};
hl.node;
var gl = G(hl), 
// node_modules/lucide-react/dist/esm/icons/chevron-right.mjs
_l = {
	name: "chevron-right",
	size: 24,
	node: [["path", {
		d: "m9 18 6-6-6-6",
		key: "mthhwq"
	}]]
};
_l.node;
var K = G(_l), 
// node_modules/lucide-react/dist/esm/icons/chevron-up.mjs
vl = {
	name: "chevron-up",
	size: 24,
	node: [["path", {
		d: "m18 15-6-6-6 6",
		key: "153udz"
	}]]
};
vl.node;
var yl = G(vl), 
// node_modules/lucide-react/dist/esm/icons/circle-question-mark.mjs
bl = {
	name: "circle-question-mark",
	size: 24,
	node: [
		["circle", {
			cx: "12",
			cy: "12",
			r: "10",
			key: "1mglay"
		}],
		["path", {
			d: "M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5",
			key: "1k8m61"
		}],
		["path", {
			d: "M12 17h.01",
			key: "p32p05"
		}]
	],
	aliases: ["help-circle", "circle-help"]
};
bl.node;
var xl = G(bl), 
// node_modules/lucide-react/dist/esm/icons/crosshair.mjs
Sl = {
	name: "crosshair",
	size: 24,
	node: [
		["circle", {
			cx: "12",
			cy: "12",
			r: "10",
			key: "1mglay"
		}],
		["line", {
			x1: "22",
			x2: "18",
			y1: "12",
			y2: "12",
			key: "l9bcsi"
		}],
		["line", {
			x1: "6",
			x2: "2",
			y1: "12",
			y2: "12",
			key: "13hhkx"
		}],
		["line", {
			x1: "12",
			x2: "12",
			y1: "6",
			y2: "2",
			key: "10w3f3"
		}],
		["line", {
			x1: "12",
			x2: "12",
			y1: "22",
			y2: "18",
			key: "15g9kq"
		}]
	]
};
Sl.node;
var Cl = G(Sl), 
// node_modules/lucide-react/dist/esm/icons/droplet.mjs
wl = {
	name: "droplet",
	size: 24,
	node: [["path", {
		d: "M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5S5 13 5 15a7 7 0 0 0 7 7",
		key: "jbeoh6"
	}]]
};
wl.node;
var Tl = G(wl), 
// node_modules/lucide-react/dist/esm/icons/ellipsis.mjs
El = {
	name: "ellipsis",
	size: 24,
	node: [
		["circle", {
			cx: "12",
			cy: "12",
			r: "1",
			key: "41hilf"
		}],
		["circle", {
			cx: "19",
			cy: "12",
			r: "1",
			key: "1wjl8i"
		}],
		["circle", {
			cx: "5",
			cy: "12",
			r: "1",
			key: "1pcz8c"
		}]
	],
	aliases: ["more-horizontal"]
};
El.node;
var eu = G(El), 
// node_modules/lucide-react/dist/esm/icons/equal.mjs
tu = {
	name: "equal",
	size: 24,
	node: [["line", {
		x1: "5",
		x2: "19",
		y1: "9",
		y2: "9",
		key: "1nwqeh"
	}], ["line", {
		x1: "5",
		x2: "19",
		y1: "15",
		y2: "15",
		key: "g8yjpy"
	}]]
};
tu.node;
var nu = G(tu), 
// node_modules/lucide-react/dist/esm/icons/eye-off.mjs
ru = {
	name: "eye-off",
	size: 24,
	node: [
		["path", {
			d: "M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.8 10.8 0 0 1-1.444 2.49",
			key: "sschsj"
		}],
		["path", {
			d: "M14.084 14.158a3 3 0 0 1-4.242-4.242",
			key: "151rxh"
		}],
		["path", {
			d: "M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143",
			key: "13bj9a"
		}],
		["path", {
			d: "m2 2 20 20",
			key: "1ooewy"
		}]
	]
};
ru.node;
var iu = G(ru), 
// node_modules/lucide-react/dist/esm/icons/eye.mjs
au = {
	name: "eye",
	size: 24,
	node: [["path", {
		d: "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0",
		key: "1nclc0"
	}], ["circle", {
		cx: "12",
		cy: "12",
		r: "3",
		key: "1v7zrd"
	}]]
};
au.node;
var ou = G(au), 
// node_modules/lucide-react/dist/esm/icons/fast-forward.mjs
su = {
	name: "fast-forward",
	size: 24,
	node: [["path", {
		d: "M12 6a2 2 0 0 1 3.414-1.414l6 6a2 2 0 0 1 0 2.828l-6 6A2 2 0 0 1 12 18z",
		key: "b19h5q"
	}], ["path", {
		d: "M2 6a2 2 0 0 1 3.414-1.414l6 6a2 2 0 0 1 0 2.828l-6 6A2 2 0 0 1 2 18z",
		key: "h7h5ge"
	}]]
};
su.node;
var cu = G(su), 
// node_modules/lucide-react/dist/esm/icons/flag.mjs
lu = {
	name: "flag",
	size: 24,
	node: [["path", {
		d: "M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528",
		key: "1jaruq"
	}]]
};
lu.node;
var uu = G(lu), 
// node_modules/lucide-react/dist/esm/icons/flame.mjs
du = {
	name: "flame",
	size: 24,
	node: [["path", {
		d: "M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4",
		key: "1slcih"
	}]]
};
du.node;
var fu = G(du), 
// node_modules/lucide-react/dist/esm/icons/heart.mjs
pu = {
	name: "heart",
	size: 24,
	node: [["path", {
		d: "M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5",
		key: "mvr1a0"
	}]]
};
pu.node;
var mu = G(pu), 
// node_modules/lucide-react/dist/esm/icons/house.mjs
hu = {
	name: "house",
	size: 24,
	node: [["path", {
		d: "M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8",
		key: "5wwlr5"
	}], ["path", {
		d: "M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
		key: "r6nss1"
	}]],
	aliases: ["home"]
};
hu.node;
var gu = G(hu), 
// node_modules/lucide-react/dist/esm/icons/info.mjs
_u = {
	name: "info",
	size: 24,
	node: [
		["circle", {
			cx: "12",
			cy: "12",
			r: "10",
			key: "1mglay"
		}],
		["path", {
			d: "M12 16v-4",
			key: "1dtifu"
		}],
		["path", {
			d: "M12 8h.01",
			key: "e9boi3"
		}]
	]
};
_u.node;
var vu = G(_u), 
// node_modules/lucide-react/dist/esm/icons/leaf.mjs
yu = {
	name: "leaf",
	size: 24,
	node: [["path", {
		d: "M11 20a10 10 0 0 0 10-10 25.9 25.9 0 0 0-1.04-7.281 1 1 0 0 0-1.755-.325C15.833 5.5 13 5.5 9.8 6.1A7 7 0 0 0 11 20",
		key: "fqyjic"
	}], ["path", {
		d: "M2 21a5 5 0 0 1 2.911-4.544C7.613 15.212 8.351 15.24 11 13",
		key: "ccekbv"
	}]]
};
yu.node;
var bu = G(yu), 
// node_modules/lucide-react/dist/esm/icons/lightbulb.mjs
xu = {
	name: "lightbulb",
	size: 24,
	node: [
		["path", {
			d: "M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5",
			key: "1gvzjb"
		}],
		["path", {
			d: "M9 18h6",
			key: "x1upvd"
		}],
		["path", {
			d: "M10 22h4",
			key: "ceow96"
		}]
	]
};
xu.node;
var Su = G(xu), 
// node_modules/lucide-react/dist/esm/icons/lock.mjs
Cu = {
	name: "lock",
	size: 24,
	node: [["rect", {
		width: "18",
		height: "11",
		x: "3",
		y: "11",
		rx: "2",
		ry: "2",
		key: "1w4ew1"
	}], ["path", {
		d: "M7 11V7a5 5 0 0 1 10 0v4",
		key: "fwvmzm"
	}]]
};
Cu.node;
var wu = G(Cu), 
// node_modules/lucide-react/dist/esm/icons/maximize-2.mjs
Tu = {
	name: "maximize-2",
	size: 24,
	node: [
		["path", {
			d: "M15 3h6v6",
			key: "1q9fwt"
		}],
		["path", {
			d: "m21 3-7 7",
			key: "1l2asr"
		}],
		["path", {
			d: "m3 21 7-7",
			key: "tjx5ai"
		}],
		["path", {
			d: "M9 21H3v-6",
			key: "wtvkvv"
		}]
	]
};
Tu.node;
var Eu = G(Tu), 
// node_modules/lucide-react/dist/esm/icons/minus.mjs
ed = {
	name: "minus",
	size: 24,
	node: [["path", {
		d: "M5 12h14",
		key: "1ays0h"
	}]]
};
ed.node;
var td = G(ed), 
// node_modules/lucide-react/dist/esm/icons/moon.mjs
nd = {
	name: "moon",
	size: 24,
	node: [["path", {
		d: "M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401",
		key: "kfwtm"
	}]]
};
nd.node;
var rd = G(nd), 
// node_modules/lucide-react/dist/esm/icons/octagon-exclamation-point.mjs
id = {
	name: "octagon-exclamation-point",
	size: 24,
	node: [
		["path", {
			d: "M12 16h.01",
			key: "1drbdi"
		}],
		["path", {
			d: "M12 8v4",
			key: "1got3b"
		}],
		["path", {
			d: "M15.312 2a2 2 0 0 1 1.414.586l4.688 4.688A2 2 0 0 1 22 8.688v6.624a2 2 0 0 1-.586 1.414l-4.688 4.688a2 2 0 0 1-1.414.586H8.688a2 2 0 0 1-1.414-.586l-4.688-4.688A2 2 0 0 1 2 15.312V8.688a2 2 0 0 1 .586-1.414l4.688-4.688A2 2 0 0 1 8.688 2z",
			key: "1fd625"
		}]
	],
	aliases: ["alert-octagon", "octagon-alert"]
};
id.node;
var ad = G(id), 
// node_modules/lucide-react/dist/esm/icons/paintbrush.mjs
od = {
	name: "paintbrush",
	size: 24,
	node: [
		["path", {
			d: "m14.622 17.897-10.68-2.913",
			key: "vj2p1u"
		}],
		["path", {
			d: "M18.376 2.622a1 1 0 1 1 3.002 3.002L17.36 9.643a.5.5 0 0 0 0 .707l.944.944a2.41 2.41 0 0 1 0 3.408l-.944.944a.5.5 0 0 1-.707 0L8.354 7.348a.5.5 0 0 1 0-.707l.944-.944a2.41 2.41 0 0 1 3.408 0l.944.944a.5.5 0 0 0 .707 0z",
			key: "18tc5c"
		}],
		["path", {
			d: "M9 8c-1.804 2.71-3.97 3.46-6.583 3.948a.507.507 0 0 0-.302.819l7.32 8.883a1 1 0 0 0 1.185.204C12.735 20.405 16 16.792 16 15",
			key: "ytzfxy"
		}]
	]
};
od.node;
var sd = G(od), 
// node_modules/lucide-react/dist/esm/icons/pause.mjs
cd = {
	name: "pause",
	size: 24,
	node: [["rect", {
		x: "14",
		y: "3",
		width: "5",
		height: "18",
		rx: "1",
		key: "kaeet6"
	}], ["rect", {
		x: "5",
		y: "3",
		width: "5",
		height: "18",
		rx: "1",
		key: "1wsw3u"
	}]]
};
cd.node;
var ld = G(cd), 
// node_modules/lucide-react/dist/esm/icons/play.mjs
ud = {
	name: "play",
	size: 24,
	node: [["path", {
		d: "M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z",
		key: "10ikf1"
	}]]
};
ud.node;
var dd = G(ud), 
// node_modules/lucide-react/dist/esm/icons/plus.mjs
fd = {
	name: "plus",
	size: 24,
	node: [["path", {
		d: "M5 12h14",
		key: "1ays0h"
	}], ["path", {
		d: "M12 5v14",
		key: "s699le"
	}]]
};
fd.node;
var pd = G(fd), 
// node_modules/lucide-react/dist/esm/icons/pointer.mjs
md = {
	name: "pointer",
	size: 24,
	node: [
		["path", {
			d: "M22 14a8 8 0 0 1-8 8",
			key: "56vcr3"
		}],
		["path", {
			d: "M18 11v-1a2 2 0 0 0-2-2 2 2 0 0 0-2 2",
			key: "15y3ke"
		}],
		["path", {
			d: "M14 10V9a2 2 0 0 0-2-2 2 2 0 0 0-2 2v1",
			key: "a9sjhz"
		}],
		["path", {
			d: "M10 9.5V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v10",
			key: "1a2yhn"
		}],
		["path", {
			d: "M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15",
			key: "g6ys72"
		}]
	]
};
md.node;
var hd = G(md), 
// node_modules/lucide-react/dist/esm/icons/rewind.mjs
gd = {
	name: "rewind",
	size: 24,
	node: [["path", {
		d: "M12 6a2 2 0 0 0-3.414-1.414l-6 6a2 2 0 0 0 0 2.828l6 6A2 2 0 0 0 12 18z",
		key: "2a1g8i"
	}], ["path", {
		d: "M22 6a2 2 0 0 0-3.414-1.414l-6 6a2 2 0 0 0 0 2.828l6 6A2 2 0 0 0 22 18z",
		key: "rg3s36"
	}]]
};
gd.node;
var _d = G(gd), 
// node_modules/lucide-react/dist/esm/icons/rotate-ccw.mjs
vd = {
	name: "rotate-ccw",
	size: 24,
	node: [["path", {
		d: "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8",
		key: "1357e3"
	}], ["path", {
		d: "M3 3v5h5",
		key: "1xhq8a"
	}]]
};
vd.node;
var yd = G(vd), 
// node_modules/lucide-react/dist/esm/icons/rotate-cw.mjs
bd = {
	name: "rotate-cw",
	size: 24,
	node: [["path", {
		d: "M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8",
		key: "1p45f6"
	}], ["path", {
		d: "M21 3v5h-5",
		key: "1q7to0"
	}]]
};
bd.node;
var xd = G(bd), 
// node_modules/lucide-react/dist/esm/icons/scissors.mjs
Sd = {
	name: "scissors",
	size: 24,
	node: [
		["circle", {
			cx: "6",
			cy: "6",
			r: "3",
			key: "1lh9wr"
		}],
		["path", {
			d: "M8.12 8.12 12 12",
			key: "1alkpv"
		}],
		["path", {
			d: "M20 4 8.12 15.88",
			key: "xgtan2"
		}],
		["circle", {
			cx: "6",
			cy: "18",
			r: "3",
			key: "fqmcym"
		}],
		["path", {
			d: "M14.8 14.8 20 20",
			key: "ptml3r"
		}]
	]
};
Sd.node;
var Cd = G(Sd), 
// node_modules/lucide-react/dist/esm/icons/search.mjs
wd = {
	name: "search",
	size: 24,
	node: [["path", {
		d: "m21 21-4.34-4.34",
		key: "14j7rj"
	}], ["circle", {
		cx: "11",
		cy: "11",
		r: "8",
		key: "4ej97u"
	}]]
};
wd.node;
var Td = G(wd), 
// node_modules/lucide-react/dist/esm/icons/send.mjs
Ed = {
	name: "send",
	size: 24,
	node: [["path", {
		d: "M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z",
		key: "16rpl6"
	}], ["path", {
		d: "M20.7 3.3 9.34 14.66",
		key: "zlf921"
	}]]
};
Ed.node;
var ef = G(Ed), 
// node_modules/lucide-react/dist/esm/icons/settings.mjs
tf = {
	name: "settings",
	size: 24,
	node: [["path", {
		d: "M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915",
		key: "1i5ecw"
	}], ["circle", {
		cx: "12",
		cy: "12",
		r: "3",
		key: "1v7zrd"
	}]]
};
tf.node;
var nf = G(tf), 
// node_modules/lucide-react/dist/esm/icons/shuffle.mjs
rf = {
	name: "shuffle",
	size: 24,
	node: [
		["path", {
			d: "m18 14 4 4-4 4",
			key: "10pe0f"
		}],
		["path", {
			d: "m18 2 4 4-4 4",
			key: "pucp1d"
		}],
		["path", {
			d: "M2 18h1.973a4 4 0 0 0 3.3-1.7l5.454-8.6a4 4 0 0 1 3.3-1.7H22",
			key: "1ailkh"
		}],
		["path", {
			d: "M2 6h1.972a4 4 0 0 1 3.6 2.2",
			key: "km57vx"
		}],
		["path", {
			d: "M22 18h-6.041a4 4 0 0 1-3.3-1.8l-.359-.45",
			key: "os18l9"
		}]
	]
};
rf.node;
var af = G(rf), 
// node_modules/lucide-react/dist/esm/icons/sliders-horizontal.mjs
of = {
	name: "sliders-horizontal",
	size: 24,
	node: [
		["path", {
			d: "M10 5H3",
			key: "1qgfaw"
		}],
		["path", {
			d: "M12 19H3",
			key: "yhmn1j"
		}],
		["path", {
			d: "M14 3v4",
			key: "1sua03"
		}],
		["path", {
			d: "M16 17v4",
			key: "1q0r14"
		}],
		["path", {
			d: "M21 12h-9",
			key: "1o4lsq"
		}],
		["path", {
			d: "M21 19h-5",
			key: "1rlt1p"
		}],
		["path", {
			d: "M21 5h-7",
			key: "1oszz2"
		}],
		["path", {
			d: "M8 10v4",
			key: "tgpxqk"
		}],
		["path", {
			d: "M8 12H3",
			key: "a7s4jb"
		}]
	]
};
of.node;
var sf = G(of), 
// node_modules/lucide-react/dist/esm/icons/sparkles.mjs
cf = {
	name: "sparkles",
	size: 24,
	node: [
		["path", {
			d: "M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z",
			key: "1s2grr"
		}],
		["path", {
			d: "M20 2v4",
			key: "1rf3ol"
		}],
		["path", {
			d: "M22 4h-4",
			key: "gwowj6"
		}],
		["circle", {
			cx: "4",
			cy: "20",
			r: "2",
			key: "6kqj1y"
		}]
	],
	aliases: ["stars"]
};
cf.node;
var lf = G(cf), 
// node_modules/lucide-react/dist/esm/icons/spline.mjs
uf = {
	name: "spline",
	size: 24,
	node: [
		["circle", {
			cx: "19",
			cy: "5",
			r: "2",
			key: "mhkx31"
		}],
		["circle", {
			cx: "5",
			cy: "19",
			r: "2",
			key: "v8kfzx"
		}],
		["path", {
			d: "M5 17A12 12 0 0 1 17 5",
			key: "1okkup"
		}]
	]
};
uf.node;
var df = G(uf), 
// node_modules/lucide-react/dist/esm/icons/square.mjs
ff = {
	name: "square",
	size: 24,
	node: [["rect", {
		width: "18",
		height: "18",
		x: "3",
		y: "3",
		rx: "2",
		key: "afitv7"
	}]]
};
ff.node;
var pf = G(ff), 
// node_modules/lucide-react/dist/esm/icons/star.mjs
mf = {
	name: "star",
	size: 24,
	node: [["path", {
		d: "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z",
		key: "1ijqcx"
	}]]
};
mf.node;
var hf = G(mf), 
// node_modules/lucide-react/dist/esm/icons/sun.mjs
gf = {
	name: "sun",
	size: 24,
	node: [
		["circle", {
			cx: "12",
			cy: "12",
			r: "4",
			key: "4exip2"
		}],
		["path", {
			d: "M12 2v2",
			key: "tus03m"
		}],
		["path", {
			d: "M12 20v2",
			key: "1lh1kg"
		}],
		["path", {
			d: "m4.93 4.93 1.41 1.41",
			key: "149t6j"
		}],
		["path", {
			d: "m17.66 17.66 1.41 1.41",
			key: "ptbguv"
		}],
		["path", {
			d: "M2 12h2",
			key: "1t8f8n"
		}],
		["path", {
			d: "M20 12h2",
			key: "1q8mjw"
		}],
		["path", {
			d: "m6.34 17.66-1.41 1.41",
			key: "1m8zz5"
		}],
		["path", {
			d: "m19.07 4.93-1.41 1.41",
			key: "1shlcs"
		}]
	]
};
gf.node;
var _f = G(gf), 
// node_modules/lucide-react/dist/esm/icons/timer.mjs
vf = {
	name: "timer",
	size: 24,
	node: [
		["line", {
			x1: "10",
			x2: "14",
			y1: "2",
			y2: "2",
			key: "14vaq8"
		}],
		["line", {
			x1: "12",
			x2: "15",
			y1: "14",
			y2: "11",
			key: "17fdiu"
		}],
		["circle", {
			cx: "12",
			cy: "14",
			r: "8",
			key: "1e1u0o"
		}]
	]
};
vf.node;
var yf = G(vf), 
// node_modules/lucide-react/dist/esm/icons/trash.mjs
bf = {
	name: "trash",
	size: 24,
	node: [
		["path", {
			d: "M10 11v6",
			key: "nco0om"
		}],
		["path", {
			d: "M14 11v6",
			key: "outv1u"
		}],
		["path", {
			d: "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6",
			key: "miytrc"
		}],
		["path", {
			d: "M3 6h18",
			key: "d0wm0j"
		}],
		["path", {
			d: "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2",
			key: "e791ji"
		}]
	],
	aliases: ["trash-2"]
};
bf.node;
var xf = G(bf), 
// node_modules/lucide-react/dist/esm/icons/triangle-exclamation-point.mjs
Sf = {
	name: "triangle-exclamation-point",
	size: 24,
	node: [
		["path", {
			d: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3",
			key: "wmoenq"
		}],
		["path", {
			d: "M12 9v4",
			key: "juzpu7"
		}],
		["path", {
			d: "M12 17h.01",
			key: "p32p05"
		}]
	],
	aliases: ["alert-triangle", "triangle-alert"]
};
Sf.node;
var Cf = G(Sf), 
// node_modules/lucide-react/dist/esm/icons/volume-2.mjs
wf = {
	name: "volume-2",
	size: 24,
	node: [
		["path", {
			d: "M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z",
			key: "uqj9uw"
		}],
		["path", {
			d: "M16 9a5 5 0 0 1 0 6",
			key: "1q6k2b"
		}],
		["path", {
			d: "M19.364 18.364a9 9 0 0 0 0-12.728",
			key: "ijwkga"
		}]
	]
};
wf.node;
var Tf = G(wf), 
// node_modules/lucide-react/dist/esm/icons/wind.mjs
Ef = {
	name: "wind",
	size: 24,
	node: [
		["path", {
			d: "M12.8 19.6A2 2 0 1 0 14 16H2",
			key: "148xed"
		}],
		["path", {
			d: "M17.5 8a2.5 2.5 0 1 1 2 4H2",
			key: "1u4tom"
		}],
		["path", {
			d: "M9.8 4.4A2 2 0 1 1 11 8H2",
			key: "75valh"
		}]
	]
};
Ef.node;
var q = G(Ef), 
// node_modules/lucide-react/dist/esm/icons/x.mjs
J = {
	name: "x",
	size: 24,
	node: [["path", {
		d: "M18 6 6 18",
		key: "1bl5f8"
	}], ["path", {
		d: "m6 6 12 12",
		key: "d8bk6v"
	}]]
};
J.node;
var ep = G(J), 
// node_modules/lucide-react/dist/esm/icons/zap.mjs
tp = {
	name: "zap",
	size: 24,
	node: [["path", {
		d: "M15.914 4a1.5 1.5 0 0 0-2.474-1.561l-9 9A1.5 1.5 0 0 0 5.5 14h4.002a.5.5 0 0 1 .471.666L8.086 20a1.5 1.5 0 0 0 2.475 1.56l9-9A1.5 1.5 0 0 0 18.5 10h-3.997a.5.5 0 0 1-.472-.667z",
		key: "1ozidm"
	}]]
};
tp.node;
// src/symbols.tsx
var np = {
	"arrow.clockwise": xd,
	"arrow.counterclockwise": yd,
	"arrow.down": nl,
	"arrow.left": il,
	"arrow.right": ol,
	"arrow.trianglehead.clockwise": xd,
	"arrow.trianglehead.counterclockwise": yd,
	"arrow.up": cl,
	"arrow.up.left.and.arrow.down.right": Eu,
	"backward.fill": _d,
	bolt: G(tp),
	"chart.bar": ul,
	checkmark: fl,
	"chevron.down": ml,
	"chevron.left": gl,
	"chevron.right": K,
	"chevron.up": yl,
	drop: Tl,
	ellipsis: eu,
	equal: nu,
	"exclamationmark.octagon": ad,
	"exclamationmark.triangle": Cf,
	eye: ou,
	"eye.slash": iu,
	flag: uu,
	flame: fu,
	"forward.fill": cu,
	gearshape: nf,
	"hand.point.right": hd,
	"hand.tap": hd,
	heart: mu,
	house: gu,
	"info.circle": vu,
	leaf: bu,
	lightbulb: Su,
	lock: wu,
	magnifyingglass: Td,
	minus: td,
	moon: rd,
	"paintbrush.pointed": sd,
	paperplane: ef,
	pause: ld,
	play: dd,
	plus: pd,
	"point.topleft.down.to.point.bottomright.curvepath": df,
	"questionmark.circle": xl,
	scissors: Cd,
	scope: Cl,
	shuffle: af,
	"slider.horizontal.3": sf,
	sparkles: lf,
	"speaker.wave.2": Tf,
	star: hf,
	stop: pf,
	"sun.max": _f,
	timer: yf,
	trash: xf,
	wind: q,
	xmark: ep
}, rp = /* @__PURE__ */ new Set([
	"play",
	"pause",
	"stop",
	"heart",
	"star",
	"drop",
	"flame",
	"bolt",
	"paperplane",
	"flag",
	"moon",
	"backward",
	"forward"
]), ip = /* @__PURE__ */ new Set();
function ap({ name: e }) {
	let t = e.replace(/\.fill$/, ""), n = np[e] ?? np[t];
	return n ? /* @__PURE__ */ U.jsx(n, {
		"aria-hidden": !0,
		strokeWidth: 2.4,
		fill: e !== t && rp.has(t) ? "currentColor" : "none"
	}) : (ip.has(e) || console.warn(`No drawing for "${e}": add one to web/controls/src/symbols.tsx`), ip.add(e), null);
}
var op = class {
	listeners = /* @__PURE__ */ new Set();
	value;
	constructor(e) {
		this.value = e;
	}
	set(e) {
		this.value = e;
		for (let e of this.listeners) e();
	}
	subscribe = (e) => (this.listeners.add(e), () => void this.listeners.delete(e));
	get = () => this.value;
}, sp = (e) => D.useSyncExternalStore(e.subscribe, e.get), cp = new op([]), lp = new op([]), up = new op({
	index: 0,
	total: 0,
	shown: !1
});
function dp(e, t) {
	let n = e.value, r = new Map(n.map((e) => [e.id, e])), i = t.map((e) => {
		let t = r.get(e.id);
		return r.delete(e.id), t && function(e, t) {
			let n = e, r = t;
			return Object.keys({
				...n,
				...r
			}).every((e) => n[e] === r[e]);
		}(t, e) ? t : e;
	});
	for (let t of r.values()) if (t.leaving) i.push(t);
	else {
		let n = {
			...t,
			leaving: !0
		};
		i.push(n), setTimeout(() => e.set(e.value.filter((e) => e !== n)), 180);
	}
	(i.length !== n.length || i.some((e, t) => e !== n[t])) && e.set(i);
}
var fp, pp = 0, mp = /* @__PURE__ */ new Map();
function hp(e) {
	fp = e;
}
function gp(e, t, n = !1) {
	fp.set(e, t), mp.set(e, {
		value: t,
		until: n ? 1e400 : pp + 1
	}), cp.set(cp.value.map((n) => n.id === e ? {
		...n,
		value: t
	} : n));
}
// src/index.tsx
var _p = 36, vp = 14.5, yp = 9, bp = document.createElement("canvas").getContext("2d");
function xp(e, t, n) {
	bp.font = `${n} ${vp}px system-ui, sans-serif`;
	let r = Math.max(...e.map((e) => bp.measureText(e).width));
	return Math.max(yp, Math.min(vp, vp * t / r));
}
function Sp({ c: e, width: t }) {
	let n = e.label.split("\n"), r = n.length, i = e.min > .5, a = { fontSize: xp(n, t / r - 16, 500) }, o = /* @__PURE__ */ U.jsx("span", {
		"aria-hidden": !0,
		className: ir("absolute inset-y-0 left-0 rounded-full p-0.5 transition-transform duration-250 ease-[cubic-bezier(0.32,0.72,0,1)]", e.value >= r && "opacity-0"),
		style: {
			width: `${100 / r}%`,
			transform: `translateX(${Math.min(e.value, r - 1) * 100}%)`
		},
		children: /* @__PURE__ */ U.jsx("span", { className: ir("block size-full rounded-full", i ? "bg-(--chosen) shadow-sm" : "bg-primary") })
	}), s = ir("relative h-full w-full gap-0 rounded-full bg-muted p-0", e.bare && "glass"), c = "relative h-full flex-1 rounded-full bg-transparent! px-2 hover:bg-transparent", l = (t) => t !== e.value && gp(e.id, t);
	return i ? /* @__PURE__ */ U.jsx(nc, {
		value: e.value,
		onValueChange: (e) => l(Number(e)),
		className: "h-full w-full",
		children: /* @__PURE__ */ U.jsxs(ic, {
			className: ir(s, "h-full!"),
			children: [o, n.map((t, n) => /* @__PURE__ */ U.jsx(ac, {
				value: n,
				disabled: e.disabled,
				style: a,
				className: ir(c, "text-foreground dark:text-foreground"),
				children: t
			}, n))]
		})
	}) : /* @__PURE__ */ U.jsxs(mc, {
		value: [String(e.value)],
		disabled: e.disabled,
		onValueChange: (e) => e.length && l(Number(e[0])),
		className: s,
		children: [o, n.map((e, t) => /* @__PURE__ */ U.jsx(hc, {
			value: String(t),
			style: a,
			className: ir(c, "text-foreground aria-pressed:text-primary-foreground"),
			children: e
		}, t))]
	});
}
function Cp({ c: e, width: t }) {
	if (e.kind === 2) return /* @__PURE__ */ U.jsx(is, {
		"aria-label": e.label,
		className: "flex h-full w-full items-center",
		disabled: e.disabled,
		value: [e.value],
		min: e.min,
		max: e.max,
		step: (e.max - e.min) / 1e3,
		onValueChange: (t) => gp(e.id, Array.isArray(t) ? t[0] : t, !0),
		onValueCommitted: () => function(e) {
			let t = mp.get(e);
			t && (t.until = pp + 1);
		}(e.id)
	});
	if (e.kind === 4) return /* @__PURE__ */ U.jsx(ps, {
		"aria-label": e.label,
		disabled: e.disabled,
		checked: e.value > .5,
		onCheckedChange: (t) => gp(e.id, +t),
		className: ir(e.bare && "not-data-checked:glass")
	});
	if (e.kind === 3) return /* @__PURE__ */ U.jsx(Sp, {
		c: e,
		width: t
	});
	let n = t - 24 - (e.symbol && e.label ? 22 : 0);
	return /* @__PURE__ */ U.jsxs(sr, {
		variant: e.kind === 1 ? "default" : e.kind === 5 ? "ghost" : "secondary",
		"aria-label": e.label || e.symbol,
		disabled: e.disabled,
		onClick: () => function(e) {
			fp.set(e, 1);
		}(e.id),
		style: { fontSize: xp([e.label], n, 600) },
		className: ir("size-full font-semibold active:scale-97 active:not-aria-[haspopup]:translate-y-0", e.kind === 0 && e.bare && "glass hover:brightness-110", e.kind === 1 && "hover:bg-primary hover:brightness-110"),
		children: [e.symbol && /* @__PURE__ */ U.jsx(ap, { name: e.symbol }), e.label]
	});
}
var wp = (e) => ({
	left: e.x,
	top: e.y,
	width: e.w,
	height: e.h
}), Tp = D.memo(function({ c: e }) {
	let t = e.kind === 4 ? Math.min(e.h / 30, e.w / 44) : e.h / _p, n = e.w / t;
	return /* @__PURE__ */ U.jsx("div", {
		className: ir("appear absolute", e.dark && "dark"),
		"data-leaving": e.leaving || void 0,
		style: wp(e),
		children: /* @__PURE__ */ U.jsx("div", {
			className: "flex items-center justify-center text-foreground",
			style: {
				width: n,
				height: e.h / t,
				transform: `scale(${t})`,
				transformOrigin: "0 0",
				...e.tint && {
					"--primary": e.tint,
					"--primary-foreground": e.ink
				}
			},
			children: /* @__PURE__ */ U.jsx(Cp, {
				c: e,
				width: n
			})
		})
	});
}), Ep = D.memo(function({ p: e }) {
	return /* @__PURE__ */ U.jsx("div", {
		className: ir("appear absolute overflow-hidden glass", e.dark && "dark"),
		"data-leaving": e.leaving || void 0,
		style: {
			...wp(e),
			borderRadius: e.radius,
			...e.clear && { backgroundColor: "transparent" }
		},
		children: e.tint && /* @__PURE__ */ U.jsx("div", {
			className: "size-full",
			style: { background: e.tint }
		})
	});
});
function em({ go: e }) {
	let { index: t, total: n, shown: r } = sp(up), i = (t, n, r, i) => /* @__PURE__ */ U.jsx(sr, {
		variant: "ghost",
		size: "icon-sm",
		"aria-label": n,
		disabled: i,
		onClick: () => e(t),
		children: /* @__PURE__ */ U.jsx(ap, { name: r })
	});
	return /* @__PURE__ */ U.jsxs("nav", {
		className: ir("dark absolute right-9 bottom-7 flex items-center gap-1 rounded-full glass p-1 text-foreground transition-opacity duration-150 focus-within:opacity-100 hover:opacity-100", r ? "opacity-100" : "opacity-20"),
		style: {
			transform: "scale(1.45)",
			transformOrigin: "100% 100%"
		},
		children: [
			i(-1, "Previous slide", "chevron.left", !t),
			/* @__PURE__ */ U.jsxs("span", {
				className: "min-w-12 text-center text-[13px] font-medium tabular-nums",
				children: [
					t + 1,
					" / ",
					n
				]
			}),
			i(1, "Next slide", "chevron.right", t >= n - 1)
		]
	});
}
function tm({ glass: e, go: t }) {
	let n = sp(cp), r = sp(lp).map((e) => /* @__PURE__ */ U.jsx(Ep, { p: e }, e.id));
	return /* @__PURE__ */ U.jsxs(U.Fragment, { children: [
		ot.createPortal(r, e),
		n.map((e) => /* @__PURE__ */ U.jsx(Tp, { c: e }, e.id)),
		/* @__PURE__ */ U.jsx(em, { go: t })
	] });
}
function nm(e, t, n, r) {
	hp(n), st.createRoot(e).render(/* @__PURE__ */ U.jsx(tm, {
		glass: t,
		go: r
	})), e.addEventListener("click", (e) => {
		e.detail && document.activeElement?.blur();
	}), e.addEventListener("pointerup", () => requestAnimationFrame(() => {
		let t = document.activeElement;
		t instanceof HTMLElement && e.contains(t) && t.blur();
	}));
}
var rm = function(e, t) {
	pp++;
	for (let t of e) {
		let e = mp.get(t.id);
		e && (pp <= e.until ? t.value = e.value : mp.delete(t.id));
	}
	dp(lp, t), dp(cp, e);
}, im = (e, t, n) => up.set({
	index: e,
	total: t,
	shown: n
});
export { nm as mount, rm as show, im as where };

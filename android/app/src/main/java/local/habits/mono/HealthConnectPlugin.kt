package local.habits.mono

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.activity.result.ActivityResultLauncher
import androidx.health.connect.client.ExperimentalHealthConnectApi
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.Period
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import kotlin.math.roundToInt
import kotlin.math.roundToLong

@CapacitorPlugin(name = "HealthConnect")
class HealthConnectPlugin : Plugin() {
    companion object {
        private const val PROVIDER_PACKAGE_NAME = "com.google.android.apps.healthdata"
    }

    private data class SleepAcc(
        var bedtime: Instant,
        var wake: Instant,
        var durationMin: Int,
        var deepMin: Int,
        var lightMin: Int,
        var remMin: Int,
        var awakeMin: Int,
        var hasStages: Boolean,
    )

    private val pluginScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val readMutex = Mutex()
    private var permissionLauncher: ActivityResultLauncher<Set<String>>? = null
    @Volatile
    private var pendingPermissionCall: PluginCall? = null
    @Volatile
    private var cachedClient: HealthConnectClient? = null
    @Volatile
    private var cachedGrantedPermissions: Set<String>? = null
    @Volatile
    private var cachedPermissionsAtMs: Long = 0L

    private fun getOrCreateClient(ctx: Context): HealthConnectClient {
        cachedClient?.let { return it }
        synchronized(this) {
            cachedClient?.let { return it }
            val created = HealthConnectClient.getOrCreate(ctx.applicationContext)
            cachedClient = created
            return created
        }
    }

    private val exercisePermission = HealthPermission.getReadPermission(ExerciseSessionRecord::class)
    private val stepsPermission = HealthPermission.getReadPermission(StepsRecord::class)
    private val sleepPermission = HealthPermission.getReadPermission(SleepSessionRecord::class)
    private val distancePermission = HealthPermission.getReadPermission(DistanceRecord::class)
    private val activeCaloriesPermission =
        HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class)
    private val totalCaloriesPermission =
        HealthPermission.getReadPermission(TotalCaloriesBurnedRecord::class)
    private val historyPermission = HealthPermission.PERMISSION_READ_HEALTH_DATA_HISTORY

    @OptIn(ExperimentalHealthConnectApi::class)
    private fun isHistoryFeatureSupported(client: HealthConnectClient): Boolean {
        return try {
            client.features.getFeatureStatus(
                HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_HISTORY,
            ) == HealthConnectFeatures.FEATURE_STATUS_AVAILABLE
        } catch (_: Exception) {
            false
        }
    }

    private val allReadPermissions: Set<String> = setOf(
        exercisePermission,
        stepsPermission,
        sleepPermission,
        distancePermission,
        activeCaloriesPermission,
        totalCaloriesPermission,
    )

    private val coreReadPermissions: Set<String> = setOf(
        exercisePermission,
        stepsPermission,
        sleepPermission,
    )

    override fun load() {
        super.load()
        val hostActivity = activity ?: return
        try {
            val contract = PermissionController.createRequestPermissionResultContract()
            permissionLauncher = hostActivity.registerForActivityResult(contract) { granted ->
                cachedGrantedPermissions = granted
                cachedPermissionsAtMs = System.currentTimeMillis()
                val call = pendingPermissionCall
                pendingPermissionCall = null
                if (call != null) {
                    call.resolve(buildPermissionResult(granted))
                }
            }
        } catch (_: Exception) {
            permissionLauncher = null
        }
    }

    override fun handleOnResume() {
        super.handleOnResume()
        cachedGrantedPermissions = null
        cachedPermissionsAtMs = 0L
    }

    override fun handleOnDestroy() {
        super.handleOnDestroy()
        pendingPermissionCall?.reject("Plugin destroyed before permission request completed.")
        pendingPermissionCall = null
        pluginScope.cancel()
    }

    @PluginMethod
    fun getAvailability(call: PluginCall) {
        val ctx = context ?: run {
            call.reject("Missing Android context")
            return
        }
        val sdkStatus = HealthConnectClient.getSdkStatus(ctx, PROVIDER_PACKAGE_NAME)
        val status = when (sdkStatus) {
            HealthConnectClient.SDK_AVAILABLE -> "available"
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "update_required"
            else -> "unavailable"
        }
        val result = JSObject()
        result.put("status", status)
        result.put("sdkStatus", sdkStatus)
        call.resolve(result)
    }

    @PluginMethod
    override fun checkPermissions(call: PluginCall) {
        val ctx = context ?: run {
            call.reject("Missing Android context")
            return
        }
        val sdkStatus = HealthConnectClient.getSdkStatus(ctx, PROVIDER_PACKAGE_NAME)
        if (sdkStatus != HealthConnectClient.SDK_AVAILABLE) {
            call.resolve(buildPermissionResult(emptySet()))
            return
        }

        pluginScope.launch {
            try {
                val client = getOrCreateClient(ctx)
                val granted = getGrantedPermissionsCached(client)
                call.resolve(buildPermissionResult(granted))
            } catch (ex: Exception) {
                call.reject("Failed to check Health Connect permissions: ${ex.message}", ex)
            }
        }
    }

    @PluginMethod
    override fun requestPermissions(call: PluginCall) {
        val ctx = context ?: run {
            call.reject("Missing Android context")
            return
        }
        val sdkStatus = HealthConnectClient.getSdkStatus(ctx, PROVIDER_PACKAGE_NAME)
        if (sdkStatus != HealthConnectClient.SDK_AVAILABLE) {
            call.reject("Health Connect is not available on this device (status=$sdkStatus).")
            return
        }

        val launcher = permissionLauncher ?: run {
            call.reject("Health Connect permission launcher is not initialized.")
            return
        }

        if (pendingPermissionCall != null) {
            call.reject("A Health Connect permission request is already in progress.")
            return
        }

        pendingPermissionCall = call
        val hostActivity = activity
        if (hostActivity == null) {
            pendingPermissionCall = null
            call.reject("Missing host Activity")
            return
        }

        cachedGrantedPermissions = null
        cachedPermissionsAtMs = 0L

        val client = getOrCreateClient(ctx)
        val permissionsToRequest = if (isHistoryFeatureSupported(client)) {
            allReadPermissions + historyPermission
        } else {
            allReadPermissions
        }

        hostActivity.runOnUiThread {
            try {
                launcher.launch(permissionsToRequest)
            } catch (ex: Exception) {
                pendingPermissionCall = null
                call.reject("Unable to launch Health Connect permissions: ${ex.message}", ex)
            }
        }
    }

    @PluginMethod
    fun openHealthConnectSettings(call: PluginCall) {
        val hostActivity = activity ?: run {
            call.reject("Missing host Activity")
            return
        }

        cachedGrantedPermissions = null
        cachedPermissionsAtMs = 0L

        hostActivity.runOnUiThread {
            try {
                val action = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                    "android.health.connect.action.MANAGE_HEALTH_PERMISSIONS"
                } else {
                    HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS
                }
                val intent = Intent(action).apply {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                        putExtra(Intent.EXTRA_PACKAGE_NAME, hostActivity.packageName)
                    }
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                try {
                    hostActivity.startActivity(intent)
                } catch (_: Exception) {
                    val fallback = Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    try {
                        hostActivity.startActivity(fallback)
                    } catch (_: Exception) {
                        val market = Intent(
                            Intent.ACTION_VIEW,
                            Uri.parse("market://details?id=$PROVIDER_PACKAGE_NAME"),
                        ).apply {
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        hostActivity.startActivity(market)
                    }
                }
                call.resolve()
            } catch (ex: Exception) {
                call.reject("Unable to open Health Connect settings: ${ex.message}", ex)
            }
        }
    }

    @PluginMethod
    fun readRange(call: PluginCall) {
        val ctx = context ?: run {
            call.reject("Missing Android context")
            return
        }
        val sdkStatus = HealthConnectClient.getSdkStatus(ctx, PROVIDER_PACKAGE_NAME)
        if (sdkStatus != HealthConnectClient.SDK_AVAILABLE) {
            call.reject("Health Connect is not available on this device.")
            return
        }

        val startDateKey = call.getString("startDateKey")
        val endDateKey = call.getString("endDateKey")
        if (startDateKey.isNullOrBlank() || endDateKey.isNullOrBlank()) {
            call.reject("startDateKey and endDateKey are required (YYYY-MM-DD).")
            return
        }

        val zoneId = try {
            val tz = call.getString("timeZone")
            if (!tz.isNullOrBlank()) ZoneId.of(tz) else ZoneId.systemDefault()
        } catch (_: Exception) {
            ZoneId.systemDefault()
        }

        val startDate = try {
            LocalDate.parse(startDateKey, DateTimeFormatter.ISO_LOCAL_DATE)
        } catch (_: Exception) {
            call.reject("Invalid startDateKey (expected YYYY-MM-DD).")
            return
        }
        val endDate = try {
            LocalDate.parse(endDateKey, DateTimeFormatter.ISO_LOCAL_DATE)
        } catch (_: Exception) {
            call.reject("Invalid endDateKey (expected YYYY-MM-DD).")
            return
        }
        if (endDate.isBefore(startDate)) {
            call.reject("endDateKey must not be before startDateKey.")
            return
        }

        pluginScope.launch {
            readMutex.withLock {
                try {
                    val client = getOrCreateClient(ctx)
                    val granted = getGrantedPermissionsCached(client)
                    val hasHistory = granted.contains(historyPermission)

                    val rawStartInstant = startDate.atStartOfDay().atZone(zoneId).toInstant()
                    val endInstant = endDate.plusDays(1).atStartOfDay().atZone(zoneId).toInstant()
                    val minAllowedInstant = if (hasHistory) {
                        Instant.EPOCH
                    } else {
                        Instant.now().minus(Duration.ofDays(29)).minus(Duration.ofHours(23))
                    }
                    val startInstant = if (rawStartInstant.isBefore(minAllowedInstant)) {
                        minAllowedInstant
                    } else {
                        rawStartInstant
                    }
                    if (!endInstant.isAfter(startInstant)) {
                        val emptyPayload = JSObject()
                        emptyPayload.put("workouts", JSArray())
                        emptyPayload.put("daily", JSArray())
                        emptyPayload.put("sleep", JSArray())
                        emptyPayload.put("stress", JSArray())
                        call.resolve(emptyPayload)
                        return@withLock
                    }
                    val startLocalDateTime = startInstant.atZone(zoneId).toLocalDate().atStartOfDay()
                    val endLocalDateTime = endDate.plusDays(1).atStartOfDay()

                    val workoutsArray = JSArray()
                    val dailyArray = JSArray()
                    val sleepArray = JSArray()
                    val dailyDistanceByDate = HashMap<String, Long>()

                    val dailyMetrics = mutableSetOf<androidx.health.connect.client.aggregate.AggregateMetric<*>>()
                    if (granted.contains(stepsPermission)) {
                        dailyMetrics.add(StepsRecord.COUNT_TOTAL)
                    }
                    if (granted.contains(activeCaloriesPermission)) {
                        dailyMetrics.add(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL)
                    }
                    if (granted.contains(totalCaloriesPermission)) {
                        dailyMetrics.add(TotalCaloriesBurnedRecord.ENERGY_TOTAL)
                    }
                    if (granted.contains(distancePermission)) {
                        dailyMetrics.add(DistanceRecord.DISTANCE_TOTAL)
                    }

                    if (dailyMetrics.isNotEmpty()) {
                        try {
                            val buckets = client.aggregateGroupByPeriod(
                                AggregateGroupByPeriodRequest(
                                    metrics = dailyMetrics,
                                    timeRangeFilter = TimeRangeFilter.between(
                                        startLocalDateTime,
                                        endLocalDateTime,
                                    ),
                                    timeRangeSlicer = Period.ofDays(1),
                                ),
                            )
                            for (bucket in buckets) {
                                val steps = bucket.result[StepsRecord.COUNT_TOTAL] ?: 0L
                                val activeKcal =
                                    bucket.result[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]
                                        ?.inKilocalories
                                        ?.roundToInt() ?: 0
                                val totalKcal =
                                    bucket.result[TotalCaloriesBurnedRecord.ENERGY_TOTAL]
                                        ?.inKilocalories
                                        ?.roundToInt()
                                val distanceMeters =
                                    bucket.result[DistanceRecord.DISTANCE_TOTAL]
                                        ?.inMeters
                                        ?.roundToLong()

                                if (
                                    steps <= 0L &&
                                    activeKcal <= 0 &&
                                    (totalKcal ?: 0) <= 0 &&
                                    (distanceMeters ?: 0L) <= 0L
                                ) {
                                    continue
                                }

                                val dayKey = bucket.startTime.toLocalDate()
                                    .format(DateTimeFormatter.ISO_LOCAL_DATE)
                                val dayObj = JSObject()
                                dayObj.put("dateKey", dayKey)
                                dayObj.put("steps", steps)
                                dayObj.put("activeCaloriesKcal", activeKcal)
                                if (totalKcal != null && totalKcal > 0) {
                                    dayObj.put("totalCaloriesKcal", totalKcal)
                                }
                                if (distanceMeters != null && distanceMeters > 0L) {
                                    dayObj.put("distanceMeters", distanceMeters)
                                    dailyDistanceByDate[dayKey] = distanceMeters
                                }
                                dayObj.put("sourceProviderId", "healthConnect")
                                dailyArray.put(dayObj)
                            }
                        } catch (ex: Exception) {
                            if (ex.message?.contains("quota", ignoreCase = true) == true) {
                                throw ex
                            }
                        }
                    }

                    // Only read lightweight session records (ExerciseSessionRecord & SleepSessionRecord).
                    // Never read raw DistanceRecord / ActiveCaloriesBurnedRecord pages, which contain tens of
                    // thousands of wearable pedometer samples and exhaust Health Connect memory/request quotas.
                    if (granted.contains(exercisePermission)) {
                        val sessions = readAllRecords(
                            client,
                            ExerciseSessionRecord::class,
                            TimeRangeFilter.between(startInstant, endInstant),
                        )
                        val runningCountByDate = HashMap<String, Int>()
                        for (session in sessions) {
                            if (mapExerciseType(session.exerciseType) == "running") {
                                val dk = session.startTime.atZone(zoneId).toLocalDate()
                                    .format(DateTimeFormatter.ISO_LOCAL_DATE)
                                runningCountByDate[dk] = (runningCountByDate[dk] ?: 0) + 1
                            }
                        }

                        for (session in sessions) {
                            val startZone = session.startZoneOffset ?: zoneId.rules.getOffset(session.startTime)
                            val sessionDateKey = session.startTime.atZone(zoneId).toLocalDate()
                                .format(DateTimeFormatter.ISO_LOCAL_DATE)
                            val durationSeconds = Duration.between(session.startTime, session.endTime)
                                .seconds
                                .coerceAtLeast(0L)
                            val sportType = mapExerciseType(session.exerciseType)

                            val item = JSObject()
                            item.put("id", session.metadata.id)
                            item.put("dateKey", sessionDateKey)
                            item.put("startedAt", session.startTime.atOffset(startZone).toString())
                            item.put("endedAt", session.endTime.atOffset(startZone).toString())
                            item.put("durationSeconds", durationSeconds)
                            item.put("sportType", sportType)
                            item.put("exerciseTypeCode", session.exerciseType)
                            if (!session.title.isNullOrBlank()) {
                                item.put("title", session.title)
                            }
                            if (!session.notes.isNullOrBlank()) {
                                item.put("notes", session.notes)
                            }
                            item.put("sourcePackage", session.metadata.dataOrigin.packageName)
                            item.put("sourceProviderId", "healthConnect")
                            if (sportType == "running" && runningCountByDate[sessionDateKey] == 1) {
                                val dayMeters = dailyDistanceByDate[sessionDateKey]
                                if (dayMeters != null && dayMeters > 0L) {
                                    item.put("distanceMeters", dayMeters)
                                }
                            }

                            workoutsArray.put(item)
                        }
                    }

                if (granted.contains(sleepPermission)) {
                    val sleepStartInstant = startInstant.minus(Duration.ofHours(16))
                    val sleepSessions = readAllRecords(
                        client,
                        SleepSessionRecord::class,
                        TimeRangeFilter.between(sleepStartInstant, endInstant),
                    )
                    val sleepByDate = linkedMapOf<String, SleepAcc>()
                    for (session in sleepSessions) {
                        val wakeLocalDate = session.endTime.atZone(zoneId).toLocalDate()
                        if (wakeLocalDate.isBefore(startDate) || wakeLocalDate.isAfter(endDate)) {
                            continue
                        }
                        val wakeDateKey = wakeLocalDate.format(DateTimeFormatter.ISO_LOCAL_DATE)

                        var deepSec = 0L
                        var lightSec = 0L
                        var remSec = 0L
                        var awakeSec = 0L
                        var asleepSec = 0L
                        val stages = session.stages
                        if (stages.isNotEmpty()) {
                            for (stage in stages) {
                                val sec = Duration.between(stage.startTime, stage.endTime)
                                    .seconds
                                    .coerceAtLeast(0L)
                                when (stage.stage) {
                                    SleepSessionRecord.STAGE_TYPE_DEEP -> {
                                        deepSec += sec
                                        asleepSec += sec
                                    }
                                    SleepSessionRecord.STAGE_TYPE_LIGHT -> {
                                        lightSec += sec
                                        asleepSec += sec
                                    }
                                    SleepSessionRecord.STAGE_TYPE_REM -> {
                                        remSec += sec
                                        asleepSec += sec
                                    }
                                    SleepSessionRecord.STAGE_TYPE_SLEEPING -> {
                                        asleepSec += sec
                                    }
                                    SleepSessionRecord.STAGE_TYPE_AWAKE,
                                    SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED,
                                    SleepSessionRecord.STAGE_TYPE_OUT_OF_BED -> {
                                        awakeSec += sec
                                    }
                                }
                            }
                        }

                        val totalMinutes = if (asleepSec > 0L) {
                            (asleepSec / 60.0).roundToInt()
                        } else {
                            (Duration.between(session.startTime, session.endTime)
                                .seconds
                                .coerceAtLeast(0L) / 60.0).roundToInt()
                        }

                        if (totalMinutes <= 0) continue

                        val existing = sleepByDate[wakeDateKey]
                        if (existing == null) {
                            sleepByDate[wakeDateKey] = SleepAcc(
                                bedtime = session.startTime,
                                wake = session.endTime,
                                durationMin = totalMinutes,
                                deepMin = (deepSec / 60.0).roundToInt(),
                                lightMin = (lightSec / 60.0).roundToInt(),
                                remMin = (remSec / 60.0).roundToInt(),
                                awakeMin = (awakeSec / 60.0).roundToInt(),
                                hasStages = stages.isNotEmpty(),
                            )
                        } else {
                            if (session.startTime.isBefore(existing.bedtime)) {
                                existing.bedtime = session.startTime
                            }
                            if (session.endTime.isAfter(existing.wake)) {
                                existing.wake = session.endTime
                            }
                            existing.durationMin += totalMinutes
                            existing.deepMin += (deepSec / 60.0).roundToInt()
                            existing.lightMin += (lightSec / 60.0).roundToInt()
                            existing.remMin += (remSec / 60.0).roundToInt()
                            existing.awakeMin += (awakeSec / 60.0).roundToInt()
                            existing.hasStages = existing.hasStages || stages.isNotEmpty()
                        }
                    }

                    for ((dateKey, acc) in sleepByDate) {
                        val obj = JSObject()
                        obj.put("dateKey", dateKey)
                        obj.put("bedtimeAt", acc.bedtime.atZone(zoneId).toOffsetDateTime().toString())
                        obj.put("wakeAt", acc.wake.atZone(zoneId).toOffsetDateTime().toString())
                        obj.put("durationMinutes", acc.durationMin)
                        if (acc.hasStages) {
                            obj.put("deepMinutes", acc.deepMin)
                            obj.put("lightMinutes", acc.lightMin)
                            obj.put("remMinutes", acc.remMin)
                            obj.put("awakeMinutes", acc.awakeMin)
                        }
                        obj.put("sourceProviderId", "healthConnect")
                        sleepArray.put(obj)
                    }
                }

                    val payload = JSObject()
                    payload.put("workouts", workoutsArray)
                    payload.put("daily", dailyArray)
                    payload.put("sleep", sleepArray)
                    payload.put("stress", JSArray())
                    call.resolve(payload)
                } catch (ex: Exception) {
                    call.reject("Failed to read Health Connect data: ${ex.message}", ex)
                }
            }
        }
    }

    private suspend fun getGrantedPermissionsCached(
        client: HealthConnectClient,
        maxAgeMs: Long = 60_000L,
    ): Set<String> {
        val now = System.currentTimeMillis()
        val cached = cachedGrantedPermissions
        if (cached != null && now - cachedPermissionsAtMs < maxAgeMs) {
            return cached
        }
        val fresh = client.permissionController.getGrantedPermissions()
        cachedGrantedPermissions = fresh
        cachedPermissionsAtMs = now
        return fresh
    }

    private suspend fun <T : androidx.health.connect.client.records.Record> readAllRecords(
        client: HealthConnectClient,
        recordType: kotlin.reflect.KClass<T>,
        timeRangeFilter: TimeRangeFilter,
        maxPages: Int = 5,
    ): List<T> {
        val all = mutableListOf<T>()
        val seenTokens = HashSet<String>()
        var pageToken: String? = null
        var pagesRead = 0
        // Health Connect IPC on Android 12/13+ can return an empty string "" instead of null
        // for response.pageToken on the final page; checking only `!= null` causes an infinite
        // tight IPC loop that immediately exhausts Health Connect's rate-limit quota.
        while (pagesRead < maxPages) {
            val response = client.readRecords(
                ReadRecordsRequest(
                    recordType = recordType,
                    timeRangeFilter = timeRangeFilter,
                    pageSize = 500,
                    pageToken = pageToken,
                ),
            )
            all.addAll(response.records)
            pagesRead += 1
            val nextToken = response.pageToken
            if (
                nextToken.isNullOrBlank() ||
                response.records.isEmpty() ||
                !seenTokens.add(nextToken)
            ) {
                break
            }
            pageToken = nextToken
        }
        return all
    }

    private fun buildPermissionResult(granted: Set<String>): JSObject {
        val grantedArr = JSArray()
        for (perm in granted) {
            grantedArr.put(perm)
        }
        val allGranted = granted.containsAll(allReadPermissions)
        val hasCoreRead = coreReadPermissions.any { granted.contains(it) }
        val hasHistoryRead = granted.contains(historyPermission)
        val result = JSObject()
        result.put("granted", grantedArr)
        result.put("allGranted", allGranted)
        result.put("hasCoreRead", hasCoreRead)
        result.put("hasHistoryRead", hasHistoryRead)
        return result
    }

    private fun mapExerciseType(exerciseType: Int): String {
        return when (exerciseType) {
            ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING,
            ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING,
            ExerciseSessionRecord.EXERCISE_TYPE_CALISTHENICS,
            ExerciseSessionRecord.EXERCISE_TYPE_BOOT_CAMP -> "strength"

            ExerciseSessionRecord.EXERCISE_TYPE_RUNNING,
            ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL -> "running"

            ExerciseSessionRecord.EXERCISE_TYPE_WALKING,
            ExerciseSessionRecord.EXERCISE_TYPE_HIKING -> "walking"

            ExerciseSessionRecord.EXERCISE_TYPE_BIKING,
            ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY -> "cycling"

            ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER,
            ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL -> "swimming"

            ExerciseSessionRecord.EXERCISE_TYPE_YOGA,
            ExerciseSessionRecord.EXERCISE_TYPE_PILATES,
            ExerciseSessionRecord.EXERCISE_TYPE_STRETCHING -> "mobility"

            ExerciseSessionRecord.EXERCISE_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING -> "hiit"
            else -> "other"
        }
    }
}

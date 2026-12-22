// ============================================================
// Controls and startup
// ============================================================

// The note number of each letter key
const LETTER_NOTES = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

// View switch
const VIEW_KEYS = { KeyT: 'triads', KeyC: 'chords', KeyN: 'notes', KeyP: 'pitches' };

// Runs an action when the element with this id is clicked
function OnClick( id, Action )
{
	document.getElementById( id ).addEventListener( 'click', Action );
}

function ConnectNeckControls()
{
	// One button for each of the twelve notes
	SHARP_NAMES.forEach( ( name, note ) =>
	{
		const button = document.createElement( 'button' );

		button.addEventListener( 'click', () => SelectRoot( note ) );
		document.getElementById( 'root-buttons' ).appendChild( button );
	} );

	OnClick( 'major-button',  () => SelectThird( MAJOR_THIRD ) );
	OnClick( 'minor-button',  () => SelectThird( MINOR_THIRD ) );
	OnClick( 'sharps-button', () => SelectNames( SHARP_NAMES ) );
	OnClick( 'flats-button',  () => SelectNames( FLAT_NAMES ) );
	OnClick( 'lines-button',  () => { showShapeLines = showShapeLines === false; DrawNeck(); } );
	OnClick( 'clock-button',  ToggleClock );

	for( const button of document.querySelectorAll( '#view-switch button' ) )
	{
		button.addEventListener( 'click', () => SelectView( button.dataset.view ) );
	}

	// Clicking the selected count again turns the filter off
	for( const button of document.querySelectorAll( '.count-button' ) )
	{
		button.addEventListener( 'click', () =>
		{
			const count = Number( button.dataset.count );

			stringCount = ( stringCount === count ) ? 0 : count;
			pinnedPitch = null;

			DrawNeck();
		} );
	}

	// One listener on the whole neck keeps working after every redraw
	OnClick( 'neck', HandleNeckClick );

	const neck = document.getElementById( 'neck' );

	neck.addEventListener( 'mouseover',  ( event ) => SetHoveredPitch( event.target.closest( '.note' ) ) );
	neck.addEventListener( 'mouseleave', () => SetHoveredPitch( null ) );
}

// Stops a playing progression, because Roman numerals and the neck depend on the key
function SelectRoot( note )
{
	if( playPlan !== null )
	{
		TogglePlay();
	}

	rootNote   = note;
	shapeStart = LowestShapeStart();

	DrawNeck();
	RenderChordBoxes();
}

function SelectThird( third )
{
	if( playPlan !== null )
	{
		TogglePlay();
	}

	thirdSize = third;

	DrawNeck();
}

function SelectNames( names )
{
	noteNames = names;

	DrawNeck();
	RenderChordBoxes();
}

function SetHoveredPitch( marker )
{
	if( view !== 'pitches' )
	{
		return;
	}

	const pitch = ( marker !== null ) ? PitchAt( Number( marker.dataset.string ), Number( marker.dataset.fret ) ) : null;

	if( pitch !== hoveredPitch )
	{
		hoveredPitch = pitch;
		HighlightPitches();
	}
}

// Every marker plays its note, then the current view may react too
function HandleNeckClick( event )
{
	const marker = event.target.closest( '.note' );

	if( marker === null )
	{
		// Clicking bare wood releases a pinned pitch
		if( view === 'pitches' )
		{
			pinnedPitch = null;

			HighlightPitches();
			SaveSettings();
		}
		return;
	}

	const string = Number( marker.dataset.string );
	const fret   = Number( marker.dataset.fret );
	const pitch  = PitchAt( string, fret );

	PlayNote( pitch );

	if( view === 'pitches' )
	{
		pinnedPitch = ( pinnedPitch === pitch ) ? null : pitch;

		HighlightPitches();
		SaveSettings();
	}
	else if( ( view === 'triads' ) && ( playPlan === null ) && ( NoteAt( string, fret ) === rootNote ) )
	{
		// Clicking a root marker moves the shape there
		shapeStart     = { string, fret };
		showShapeLines = true;

		DrawNeck();
	}
}

function ConnectDrumControls()
{
	OnClick( 'play-button', TogglePlay );

	OnClick( 'rock-button', () =>
	{
		pattern = ReadBeat( ROCK_BEAT );

		ShowPattern();
		MarkChanged();
	} );

	OnClick( 'metronome-button', () =>
	{
		pattern = ReadBeat( METRONOME_BEAT );

		ShowPattern();
		MarkChanged();
	} );

	OnClick( 'clear-button', () =>
	{
		pattern = DRUM_NAMES.map( () => Array( STEPS ).fill( false ) );

		ShowPattern();
		MarkChanged();
	} );

	// input fires while dragging, change fires after typing is finished
	const ChangeBpm = ( event ) =>
	{
		const before = bpm;

		SetBpm( event.target.value );

		if( bpm !== before )
		{
			MarkChanged();
		}
	};

	document.getElementById( 'bpm-slider' ).addEventListener( 'input', ChangeBpm );
	document.getElementById( 'bpm-input' ).addEventListener( 'change', ChangeBpm );

	OnClick( 'bpm-up',   () => ChangeBpm( { target: { value: bpm + 1 } } ) );
	OnClick( 'bpm-down', () => ChangeBpm( { target: { value: bpm - 1 } } ) );
}

// Makes the space bar always start or stop, whatever was clicked last
// The one exception is the progression box, where a space is just a space
function ConnectSpaceBar()
{
	// Normally space presses the last clicked button again, preventDefault stops that
	// The final true handles the key before any button or input receives it
	window.addEventListener( 'keydown', ( event ) =>
	{
		const isClockKey = ( event.code === 'Space' ) && ( event.ctrlKey === true );

		// Ctrl with space works in the progression box too, because it types nothing there
		const isTyping = ( event.target.id === 'progression-input' ) && ( isClockKey === false );

		if( ( event.code !== 'Space' ) || ( isTyping === true ) || ( IsDialogOpen() === true ) )
		{
			return;
		}

		event.preventDefault();
		event.stopPropagation();

		// ignores auto repeat when the key is held down
		if( event.repeat === true )
		{
			return;
		}

		if( ( isClockKey === true ) && ( event.shiftKey === true ) )
		{
			ResetClock();
		}
		else if( isClockKey === true )
		{
			ToggleClock();
		}
		else
		{
			TogglePlay();
		}
	}, true );

	// Some browsers click the button when the key is released, so block that too
	window.addEventListener( 'keyup', ( event ) =>
	{
		if( ( event.code === 'Space' ) && ( event.target.id !== 'progression-input' ) && ( IsDialogOpen() === false ) )
		{
			event.preventDefault();
			event.stopPropagation();
		}
	}, true );
}

// Stops the Tab key from moving focus around the page
// Dialogs keep it, because Tab is the only way to move inside them by keyboard
function ConnectTabKey()
{
	window.addEventListener( 'keydown', ( event ) =>
	{
		if( ( event.key === 'Tab' ) && ( IsDialogOpen() === false ) )
		{
			event.preventDefault();
		}
	}, true );
}

// A letter picks that root, Shift and a letter picks its sharp
// Shift with E gives F and Shift with B gives C, because those are the same sounds
function ConnectLetterKeys()
{
	window.addEventListener( 'keydown', ( event ) =>
	{
		// Leaves browser shortcuts such as Ctrl and F alone
		if( ( event.ctrlKey === true ) || ( event.metaKey === true ) || ( event.altKey === true ) || ( IsDialogOpen() === true ) || ( IsReportOpen() === true ) )
		{
			return;
		}

		// Typing in a box must not change the root
		if( event.target.matches( 'input[type="text"], input[type="number"]' ) === true )
		{
			return;
		}

		const letter = event.key.toLowerCase();

		if( ( ShowsShapes() === false ) || ( Object.hasOwn( LETTER_NOTES, letter ) === false ) )
		{
			return;
		}

		if( ( view === 'chords' ) && ( UsesKey() === false ) )
		{
			return;
		}

		SelectRoot( ( LETTER_NOTES[ letter ] + ( ( event.shiftKey === true ) ? 1 : 0 ) ) % 12 );
	} );
}

// Moves to the next shape (1) or the previous one (-1), going around at the ends
function StepShape( direction )
{
	// The progression decides the shape while it plays
	if( playPlan !== null )
	{
		return;
	}

	const starts = ShapeStartsFor( rootNote, thirdSize );

	let index = starts.findIndex( start => ( start.string === shapeStart.string ) && ( start.fret === shapeStart.fret ) );

	if( index >= 0 )
	{
		index += direction;
	}
	else if( direction > 0 )
	{
		// The current root has no shape, so take the first one further up
		index = starts.findIndex( start => start.fret > shapeStart.fret );
	}
	else
	{
		index = starts.findLastIndex( start => start.fret < shapeStart.fret );
	}

	// Adding the length first keeps the result from going negative
	shapeStart     = starts[ ( index + starts.length ) % starts.length ];
	showShapeLines = true;

	DrawNeck();
}

// Moves the first shape of the progression, the other chords follow it
function StepProgression( direction )
{
	const first = FirstChord();

	if( ( playPlan !== null ) || ( first === null ) )
	{
		return;
	}

	const starts = ShapeStartsFor( first.root, first.third );
	const index  = starts.findIndex( start => ( start.string === first.start.string ) && ( start.fret === first.start.fret ) );

	progressionStart = starts[ ( index + direction + starts.length ) % starts.length ];

	DrawNeck();
}

// Left and right arrows move along the neck, in the triads and chords views
function ConnectArrowKeys()
{
	window.addEventListener( 'keydown', ( event ) =>
	{
		const direction = { ArrowLeft: -1, ArrowRight: 1 }[ event.key ];

		// The tempo box and slider keep their own use of the arrows
		if( ( direction === undefined ) || ( ShowsShapes() === false ) || ( event.target.tagName === 'INPUT' ) || ( IsDialogOpen() === true ) || ( IsReportOpen() === true ) )
		{
			return;
		}

		if( ( event.ctrlKey === true ) || ( event.metaKey === true ) || ( event.altKey === true ) || ( IsDialogOpen() === true ) )
		{
			return;
		}

		event.preventDefault();

		if( ( view === 'chords' ) && ( event.shiftKey === true ) )
		{
			StepPreview( direction );
		}
		else if( ( view === 'chords' ) && ( FirstChord() !== null ) )
		{
			StepProgression( direction );
		}
		else
		{
			StepShape( direction );
		}
	} );
}

// Shows one of the four views
function SelectView( name )
{
	// The progression is only shown in the triads view
	if( playPlan !== null )
	{
		TogglePlay();
	}

	view         = name;
	hoveredPitch = null;

	DrawNeck();
}

// Alt and T, C, N or P pick Triads, Chords, Notes or Pitches
function ConnectViewKeys()
{
	window.addEventListener( 'keydown', ( event ) =>
	{
		const name = VIEW_KEYS[ event.code ];

		if( ( name === undefined )
			|| ( event.altKey   === false )
			|| ( event.shiftKey === true )
			|| ( event.ctrlKey  === true )
			|| ( event.metaKey  === true )
			|| ( IsDialogOpen() === true )
			|| ( IsReportOpen() === true ) )
		{
			return;
		}

		// Alt with a letter can type a symbol on a Mac, so this stops that
		event.preventDefault();

		if( event.repeat === false )
		{
			SelectView( name );
		}
	}, true );
}

// Alt and S turn the chord notes on or off, the same as the speaker button
function ConnectSoundKey()
{
	window.addEventListener( 'keydown', ( event ) =>
	{
		if( ( event.code !== 'KeyS' )
			|| ( event.altKey   === false )
			|| ( event.shiftKey === true )
			|| ( event.ctrlKey  === true )
			|| ( event.metaKey  === true )
			|| ( IsDialogOpen() === true )
			|| ( IsReportOpen() === true ) )
		{
			return;
		}

		// Alt with a letter can type a symbol on a Mac, so this stops that
		event.preventDefault();

		if( event.repeat === false )
		{
			ToggleSound();
		}
	}, true );
}

// Ctrl with up or down moves through the saved progressions
// Ctrl with left or right shows the previous or next chord, as if its card was clicked
function ConnectCtrlArrowKeys()
{
	window.addEventListener( 'keydown', ( event ) =>
	{
		const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[ event.key ];

		if( ( step === undefined )
			|| ( event.ctrlKey  === false )
			|| ( event.shiftKey === true )
			|| ( event.altKey   === true )
			|| ( event.metaKey  === true )
			|| ( IsDialogOpen() === true )
			|| ( IsReportOpen() === true ) )
		{
			return;
		}

		if( ( event.key === 'ArrowUp' ) || ( event.key === 'ArrowDown' ) )
		{
			event.preventDefault();
			StepProgressionList( step );
			return;
		}

		// In a text or number box Ctrl and left or right jump by word
		if( ( ShowsShapes() === false )
			|| ( event.target.matches( 'input[type="text"], input[type="number"]' ) === true ) )
		{
			return;
		}

		event.preventDefault();
		StepPreview( step );
	}, true );
}

// F1 shows the shortcuts instead of the browser help, and so does the help button
function ShowHelp()
{
	if( IsDialogOpen() === false )
	{
		document.getElementById( 'help-dialog' ).showModal();
	}
}

function ConnectHelpKey()
{
	OnClick( 'help-button', ShowHelp );

	window.addEventListener( 'keydown', ( event ) =>
	{
		if( ( event.key !== 'F1' )
			|| ( event.ctrlKey  === true )
			|| ( event.altKey   === true )
			|| ( event.shiftKey === true )
			|| ( event.metaKey  === true ) )
		{
			return;
		}

		event.preventDefault();

		if( event.repeat === false )
		{
			ShowHelp();
		}
	}, true );
}

// Startup
ConnectNeckControls();
ConnectLetterKeys();
ConnectTabKey();
ConnectArrowKeys();
ConnectViewKeys();
ConnectSoundKey();
ConnectCtrlArrowKeys();
ConnectHelpKey();
ConnectDrumControls();
ConnectProgressionControls();
ConnectMixer();
ConnectBackupControls();
ConnectShareControls();
ConnectReportControls();
ConnectSpaceBar();

shapeStart = LowestShapeStart();

LoadSettings();    // replaces the defaults with whatever was saved
AddPresets();

DrawNeck();
BuildDrumGrid();
ShowPattern();
SetBpm( bpm );

document.getElementById( 'progression-input' ).value = progressionText;

ShowLoopButton();
ShowSoundButton();
ApplyVolumes();
ShowExportButton();
RenderChordBoxes();
RenderProgressionList();
